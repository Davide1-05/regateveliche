"""
Assistente giuria - proxy verso il servizio esterno `servizio_assistente.py`.

    pagina del sito -> questo backend (tiene il token) -> servizio assistente (GPU, fuori da Docker)

Il browser non parla mai con il servizio e non conosce il token: indirizzo e token
arrivano dalle variabili d'ambiente ASSISTENTE_URL e ASSISTENTE_TOKEN.
"""

import logging
import threading
from typing import Any, Dict

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from backend.auth import require_role
from backend.config import get_settings
from backend.models import User
from backend.rate_limit import RateLimiter

logger = logging.getLogger("sail.assistente_giuria")

router = APIRouter(prefix="/api/assistente-giuria", tags=["Assistente Giuria"])

# Ruoli che possono usare l'assistente (giudici, ufficiali di regata, admin)
RUOLI_ASSISTENTE = ["race_official", "jury", "admin"]
require_assistente = require_role(RUOLI_ASSISTENTE)

LUNGHEZZA_MIN, LUNGHEZZA_MAX = 20, 4000  # gli stessi limiti del servizio

# Limite per utente: 20 domande ogni 10 minuti, e una sola domanda in corso alla volta
# (la GPU è una sola: inutile mettere in coda più domande dello stesso utente).
domande_per_utente = RateLimiter(max_attempts=20, window_seconds=10 * 60)
_in_corso: set = set()
_in_corso_lock = threading.Lock()


class DomandaAssistente(BaseModel):
    incidente: str = Field(..., min_length=LUNGHEZZA_MIN, max_length=LUNGHEZZA_MAX)


def _base_url() -> str:
    return get_settings().ASSISTENTE_URL.rstrip("/")


def _messaggio_servizio(risposta: httpx.Response) -> str:
    try:
        return str(risposta.json().get("errore", ""))
    except Exception:
        return ""


@router.get("/salute", summary="Stato dell'assistente giuria")
def salute(current_user: User = Depends(require_assistente)) -> Dict[str, Any]:
    """
    Risponde sempre 200: il campo `disponibile` dice alla pagina se può abilitare il pulsante.
    """
    try:
        r = httpx.get(f"{_base_url()}/salute", timeout=10)
        dati = r.json()
    except Exception as e:
        logger.warning("Assistente giuria non raggiungibile: %s", e)
        return {
            "disponibile": False,
            "occupato": False,
            "casi": None,
            "messaggio": "Servizio dell'assistente non raggiungibile (computer con la GPU spento o servizio non avviato).",
        }

    disponibile = r.status_code == 200 and dati.get("stato") == "ok"
    messaggio = None
    if not disponibile:
        if not dati.get("modello_chat"):
            messaggio = "Il modello linguistico (Unsloth Studio) non è acceso."
        elif not dati.get("embedding"):
            messaggio = "Il motore di ricerca dei casi (bge-m3) non è acceso."
        else:
            messaggio = "L'assistente non è disponibile."
    return {
        "disponibile": disponibile,
        "occupato": bool(dati.get("occupato")),
        "casi": dati.get("casi"),
        "messaggio": messaggio,
    }


@router.post("/chiedi", summary="Chiedi all'assistente giuria il caso pertinente")
def chiedi(
    domanda: DomandaAssistente,
    current_user: User = Depends(require_assistente),
) -> Dict[str, Any]:
    """
    Inoltra l'incidente al servizio e restituisce la sua risposta così com'è.
    Tempo tipico 9-10 s; può aspettare il turno se la GPU è occupata.
    """
    settings = get_settings()
    utente = str(current_user.id)

    domande_per_utente.check(utente)
    with _in_corso_lock:
        if utente in _in_corso:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Hai già una domanda in corso: attendi la risposta prima di farne un'altra.",
            )
        _in_corso.add(utente)
    domande_per_utente.hit(utente)

    headers = {}
    if settings.ASSISTENTE_TOKEN:
        headers["Authorization"] = f"Bearer {settings.ASSISTENTE_TOKEN}"

    try:
        r = httpx.post(
            f"{_base_url()}/chiedi",
            json={"incidente": domanda.incidente.strip()},
            headers=headers,
            timeout=httpx.Timeout(settings.ASSISTENTE_TIMEOUT_S, connect=10),
        )
    except httpx.TimeoutException:
        raise HTTPException(
            status_code=status.HTTP_504_GATEWAY_TIMEOUT,
            detail="L'assistente non ha risposto in tempo. Riprova tra qualche minuto.",
        )
    except httpx.HTTPError as e:
        logger.warning("Assistente giuria non raggiungibile: %s", e)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Assistente non disponibile: il servizio non è raggiungibile.",
        )
    finally:
        with _in_corso_lock:
            _in_corso.discard(utente)

    if r.status_code == 200:
        return r.json()

    dettaglio = _messaggio_servizio(r)
    if r.status_code == 400:
        raise HTTPException(status_code=400, detail=f"Testo non valido: {dettaglio or 'controlla la descrizione'}.")
    if r.status_code == 401:
        logger.error("Il servizio dell'assistente ha rifiutato il token (ASSISTENTE_TOKEN diverso da SERVIZIO_TOKEN)")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Assistente non configurato correttamente (token). Avvisa l'amministratore.",
        )
    if r.status_code == 503:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="L'assistente è occupato con altre domande. Riprova tra poco.",
        )
    if r.status_code == 502:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Assistente non disponibile: il modello è spento.",
        )
    logger.error("Risposta inattesa dall'assistente: %s %s", r.status_code, dettaglio)
    raise HTTPException(
        status_code=status.HTTP_502_BAD_GATEWAY,
        detail="Errore imprevisto dell'assistente. Riprova più tardi.",
    )


def register_assistente_giuria_routes(app):
    """Registra le rotte dell'assistente giuria nell'applicazione FastAPI."""
    app.include_router(router)
