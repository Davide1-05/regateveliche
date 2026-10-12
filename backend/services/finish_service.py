"""Logica per la registrazione degli arrivi con foto (modulo "Arrivi").

Questo modulo NON dipende da FastAPI né dal database: contiene solo funzioni
pure (verifica dei file, interpretazione degli orari, calcolo dell'ordine di
arrivo), così si possono testare facilmente.

Convenzioni:
- tutti gli orari sono UTC "naive" (senza fuso), come nel resto del progetto;
- un orario ricevuto senza fuso orario viene interpretato come UTC.
"""
from __future__ import annotations

import hashlib
import math
from datetime import datetime, timedelta, timezone
from typing import Any, List, Optional, Sequence, Tuple

# Stati ammessi per un arrivo (codici del regolamento di regata, Appendice A)
FINISHED = "finished"
VALID_STATUSES = (FINISHED, "DNF", "DNS", "OCS", "DSQ")

# Foto
MAX_PHOTO_BYTES = 10 * 1024 * 1024  # 10 MB

# Tolleranze sull'istante di scatto dichiarato dal telefono
MAX_FUTURE_SKEW = timedelta(seconds=5)
MAX_AGE = timedelta(hours=24)


# ---------------------------------------------------------------------------
# File
# ---------------------------------------------------------------------------

def detect_image_type(data: bytes) -> Optional[Tuple[str, str]]:
    """Riconosce il tipo reale di un'immagine dai primi byte del file.

    Non ci si fida né del nome né del Content-Type dichiarato dal client.
    Restituisce (content_type, estensione) oppure None se non è un formato ammesso.
    """
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg", "jpg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png", "png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp", "webp"
    return None


def sha256_hex(data: bytes) -> str:
    """Impronta SHA-256 del file originale (serve a provare che non è stato modificato)."""
    return hashlib.sha256(data).hexdigest()


# ---------------------------------------------------------------------------
# Orari
# ---------------------------------------------------------------------------

def utcnow() -> datetime:
    return datetime.now(timezone.utc).replace(tzinfo=None)


def to_naive_utc(value: datetime) -> datetime:
    """Converte un datetime (con o senza fuso) in UTC senza fuso."""
    if value.tzinfo is not None:
        return value.astimezone(timezone.utc).replace(tzinfo=None)
    return value


def iso_z(value: Optional[datetime]) -> Optional[str]:
    """Formatta un orario UTC come ISO 8601 con millisecondi e suffisso Z."""
    if value is None:
        return None
    return value.isoformat(timespec="milliseconds") + "Z"


def parse_capture_time(value: Any, now: Optional[datetime] = None) -> datetime:
    """Interpreta l'istante di scatto inviato dal telefono.

    Accetta una stringa ISO 8601 (es. "2026-10-11T10:27:03.123Z") oppure un
    numero di millisecondi dal 1970 (anche come stringa). Rifiuta istanti nel
    futuro (oltre 5 secondi) o più vecchi di 24 ore: indicano un orologio
    sbagliato o un dato manomesso.
    """
    now = now or utcnow()
    if value is None or str(value).strip() == "":
        raise ValueError("Istante di scatto mancante")
    text = str(value).strip()

    parsed: Optional[datetime] = None
    try:
        number = float(text)
    except ValueError:
        number = None

    if number is not None:
        if not math.isfinite(number):
            raise ValueError("Istante di scatto non valido")
        seconds = number / 1000.0 if abs(number) >= 1e11 else number
        try:
            parsed = datetime.fromtimestamp(seconds, tz=timezone.utc).replace(tzinfo=None)
        except (OverflowError, OSError, ValueError):
            raise ValueError("Istante di scatto non valido")
    else:
        iso = text[:-1] + "+00:00" if text.endswith(("Z", "z")) else text
        try:
            parsed = to_naive_utc(datetime.fromisoformat(iso))
        except ValueError:
            raise ValueError("Formato dell'istante di scatto non valido")

    if parsed > now + MAX_FUTURE_SKEW:
        raise ValueError("L'istante di scatto è nel futuro: controlla l'orologio del telefono")
    if parsed < now - MAX_AGE:
        raise ValueError("L'istante di scatto è più vecchio di 24 ore")
    return parsed


# ---------------------------------------------------------------------------
# Ordine di arrivo
#
# Le funzioni lavorano su oggetti con gli attributi:
#   id, status, finish_time (datetime o None), finish_order (int o None)
# Servono sia le righe del database sia semplici oggetti di prova.
# ---------------------------------------------------------------------------

def _finished_sorted(entries: Sequence[Any]) -> List[Any]:
    fin = [e for e in entries if e.status == FINISHED]
    return sorted(fin, key=lambda e: (e.finish_order is None, e.finish_order or 0))


def _renumber(finished: Sequence[Any]) -> None:
    for position, entry in enumerate(finished, start=1):
        entry.finish_order = position


def normalize_after_change(entries: Sequence[Any]) -> None:
    """Rinumera da 1 gli arrivati (mantenendo l'ordine) e azzera l'ordine degli altri."""
    _renumber(_finished_sorted(entries))
    for entry in entries:
        if entry.status != FINISHED:
            entry.finish_order = None


def place_new_entry(existing: Sequence[Any], new_entry: Any) -> None:
    """Inserisce una barca nell'ordine di arrivo in base al suo orario.

    - `existing` sono gli arrivi già presenti (senza `new_entry`);
    - la barca va davanti alla prima già registrata con orario successivo;
    - a parità di orario (stessa foto) resta dietro a quelle già inserite,
      quindi il giudice le inserisce nell'ordine in cui le vede tagliare la linea;
    - senza orario va in fondo.
    Gli ordini manuali già impostati dal giudice non vengono toccati.
    """
    if new_entry.status != FINISHED:
        new_entry.finish_order = None
        normalize_after_change(list(existing))
        return

    finished = _finished_sorted(existing)
    position = len(finished)
    if new_entry.finish_time is not None:
        for index, entry in enumerate(finished):
            if entry.finish_time is not None and new_entry.finish_time < entry.finish_time:
                position = index
                break
    finished.insert(position, new_entry)
    _renumber(finished)
    for entry in existing:
        if entry.status != FINISHED:
            entry.finish_order = None


def apply_manual_order(entries: Sequence[Any], ordered_ids: Sequence[Any]) -> None:
    """Applica l'ordine deciso dal giudice.

    `ordered_ids` deve contenere esattamente gli id delle barche arrivate,
    senza doppioni e senza mancanze.
    """
    wanted = [str(i) for i in ordered_ids]
    if len(set(wanted)) != len(wanted):
        raise ValueError("L'elenco contiene barche duplicate")

    finished = {str(e.id): e for e in entries if e.status == FINISHED}
    if set(wanted) != set(finished):
        raise ValueError("L'elenco deve contenere tutte e sole le barche arrivate")

    _renumber([finished[i] for i in wanted])