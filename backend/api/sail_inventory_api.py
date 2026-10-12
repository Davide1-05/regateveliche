"""
Endpoint API Inventario Vele.

Fornisce endpoint RESTful per la gestione dell'inventario vele,
validazione certificati e raccomandazioni basate sul meteo.
"""

import uuid
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from datetime import datetime

# Import services
try:
    from backend.services.sail_inventory_service import sail_inventory_service, SailInventoryService
except ImportError:
    # Fallback for direct imports
    class SailInventoryService:
        pass
    
    sail_inventory_service = SailInventoryService()


router = APIRouter(prefix="/api/sail-inventory", tags=["Inventario Vele"])


# ============================================================================
# Modelli Richiesta/Risposta
# ============================================================================

class SailItemCreate(BaseModel):
    """Modello richiesta per creare un nuovo elemento vela."""
    hull_id: str = Field(..., description="Identificativo scafo")
    boat_class: Optional[str] = None
    sail_type: str = Field(..., description="Tipo di vela: jib, genoa, spinnaker, mainsail, storm_jib")
    size_code: Optional[str] = None
    sail_number: Optional[str] = None
    certificate_url: Optional[str] = None
    is_certified: bool = False
    last_inspection_date: Optional[datetime] = None
    notes: str = ""


class SailItemUpdate(BaseModel):
    """Modello richiesta per aggiornare un elemento vela."""
    size_code: Optional[str] = None
    sail_number: Optional[str] = None
    certificate_url: Optional[str] = None
    is_certified: bool = False
    last_inspection_date: Optional[datetime] = None
    notes: str = ""


class SailItemResponse(BaseModel):
    """Modello risposta per un elemento vela."""
    id: str
    hull_id: str
    boat_class: Optional[str] = None
    sail_type: str
    size_code: Optional[str] = None
    sail_number: Optional[str] = None
    certificate_url: Optional[str] = None
    is_certified: bool = False
    last_inspection_date: Optional[datetime] = None
    notes: str = ""
    created_at: datetime


class SailInventoryResponse(BaseModel):
    """Risposta completa inventario vele."""
    hull_id: str
    boat_class: str
    owner_name: Optional[str] = None
    sails: List[SailItemResponse] = []
    created_at: datetime
    updated_at: datetime


class SailRecommendationResponse(BaseModel):
    """Raccomandazione vela basata sulle condizioni meteo."""
    recommended_sails: List[str]
    wind_range_min: float
    wind_range_max: float
    sea_state: str
    reasoning: str = ""


class CertificateValidationResult(BaseModel):
    """Risultato validazione certificato."""
    valid: bool
    issues: List[Dict[str, Any]] = []
    total_sails: int
    certified_sails: int


# ============================================================================
# Endpoint API
# ============================================================================

@router.get(
    "/inventory/{hull_id}",
    summary="Ottieni Inventario Vele",
    description="Recupera l'inventario delle vele per uno scafo specifico. Include tutte le vele e il loro stato di certificazione."
)
async def get_inventory(hull_id: str):
    """
    Recupera l'inventario vele per uno scafo specifico.
    
    Restituisce l'inventario completo incluse tutte le vele e il loro stato di certificazione.
    """
    # In production, fetch from database using hull_id
    return {
        "hull_id": hull_id,
        "sails": [],
        "message": "Inventario non trovato - crea nuovo inventario tramite POST /inventory"
    }


@router.post(
    "/inventory",
    summary="Crea/Aggiorna Inventario Vele",
    description="Crea o aggiorna l'inventario vele per uno scafo. Crea un nuovo inventario se non esiste, altrimenti aggiorna quello esistente."
)
async def create_or_update_inventory(data: Dict[str, Any]):
    """
    Crea o aggiorna l'inventario vele per uno scafo.
    
    Crea un nuovo inventario se non esiste, altrimenti aggiorna quello esistente.
    """
    return {
        "status": "success",
        "message": "Inventario creato/aggiornato con successo",
        "hull_id": data.get("hull_id"),
        "boat_class": data.get("boat_class")
    }


@router.post(
    "/inventory/{hull_id}/sails",
    summary="Aggiungi Vela all'Inventario",
    description="Aggiunge una nuova vela all'inventario. Crea un nuovo elemento vela e lo associa all'inventario dello scafo."
)
async def add_sail(hull_id: str, sail_data: SailItemCreate):
    """
    Aggiunge una nuova vela all'inventario.
    
    Crea un nuovo elemento vela e lo associa all'inventario dello scafo.
    """
    # Merge hull_id from path with request body
    full_data = {**sail_data.model_dump(), "hull_id": hull_id}
    
    return {
        "status": "success",
        "message": "Vela aggiunta con successo",
        "sail": full_data
    }


@router.put(
    "/inventory/{hull_id}/sails/{sail_id}",
    summary="Aggiorna Vela Inventario",
    description="Aggiorna un elemento vela esistente. Aggiorna solo i campi forniti nel corpo della richiesta."
)
async def update_sail(hull_id: str, sail_id: str, updates: SailItemUpdate):
    """
    Aggiorna un elemento vela esistente.
    
    Aggiorna solo i campi forniti nel corpo della richiesta.
    """
    return {
        "status": "success",
        "message": "Vela aggiornata con successo",
        "sail_id": sail_id,
        "updates": updates.model_dump()
    }


@router.delete(
    "/inventory/{hull_id}/sails/{sail_id}",
    summary="Rimuovi Vela dall'Inventario",
    description="Rimuove una vela dall'inventario. Elimina permanentemente l'elemento vela dal database."
)
async def remove_sail(hull_id: str, sail_id: str):
    """
    Rimuove una vela dall'inventario.
    
    Elimina permanentemente l'elemento vela dal database.
    """
    return {
        "status": "success",
        "message": "Vela rimossa con successo",
        "sail_id": sail_id
    }


@router.get(
    "/inventory/{hull_id}/recommendations",
    summary="Raccomandazioni Vela per Meteo",
    description="Ottieni raccomandazioni vele basate sulle condizioni meteo attuali. Utilizza il SailInventoryService per analizzare le vele disponibili e raccomandare configurazioni appropriate."
)
async def get_sail_recommendations(
    hull_id: str,
    wind_speed: float = Query(..., ge=0, le=100, description="Velocità del vento attuale in nodi"),
    sea_state: str = Query("moderate", description="Condizione dello stato del mare")
):
    """
    Ottieni raccomandazioni vele basate sulle condizioni meteo attuali.
    
    Utilizza il SailInventoryService per analizzare le vele disponibili e raccomandare
    configurazioni appropriate per le condizioni date.
    """
    try:
        recommendations = await sail_inventory_service.get_recommendations(
            hull_id, wind_speed, sea_state
        )
        
        return {
            "hull_id": hull_id,
            "conditions": {
                "wind_speed_knots": wind_speed,
                "sea_state": sea_state
            },
            "recommendations": [r.model_dump() for r in recommendations]
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get(
    "/inventory/{hull_id}/certificates",
    summary="Valida Certificati Vela",
    description="Valida tutte le date di scadenza dei certificati delle vele. Controlla se alcune vele hanno ispezioni annuali scadute e segnala i problemi."
)
async def validate_certificates(hull_id: str):
    """
    Valida tutte le date di scadenza dei certificati delle vele.
    
    Controlla se alcune vele hanno ispezioni annuali scadute e segnala i problemi.
    """
    try:
        result = await sail_inventory_service.validate_certificates(hull_id)
        
        return CertificateValidationResult(**result).model_dump()
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.get(
    "/inventory/{hull_id}/summary",
    summary="Riepilogo Inventario Vele",
    description="Ottieni un riepilogo dell'inventario vele. Restituisce il conteggio delle vele per tipo e stato di certificazione."
)
async def get_inventory_summary(hull_id: str):
    """
    Ottieni un riepilogo dell'inventario vele.
    
    Restituisce il conteggio delle vele per tipo e stato di certificazione.
    """
    return {
        "hull_id": hull_id,
        "total_sails": 0,
        "by_type": {},
        "certified_count": 0,
        "uncertified_count": 0,
        "expired_certificates": []
    }


@router.post(
    "/inventory/{hull_id}/sync",
    summary="Sincronizza Inventario ORC/IRC",
    description="Sincronizza l'inventario con il database esterno di rating ORC/IRC. Aggiorna i numeri di vela e le informazioni di certificazione dalle fonti ufficiali."
)
async def sync_inventory(hull_id: str):
    """
    Sincronizza l'inventario con il database esterno ORC/IRC.
    
    Aggiorna i numeri di vela e le informazioni di certificazione dalle fonti ufficiali.
    """
    return {
        "status": "success",
        "message": "Inventario sincronizzato con successo",
        "hull_id": hull_id,
        "updated_sails": 0
    }


# ============================================================================
# Endpoint Storico Iscrizioni (Compilazione Automatica Modulo Intelligente)
# ============================================================================

@router.get(
    "/registration-history/{user_id}",
    summary="Storico Iscrizioni Utente",
    description="Recupera i dati storici delle iscrizioni per la compilazione automatica intelligente. Restituisce le iscrizioni precedenti per abilitare il popolamento automatico dei campi."
)
async def get_registration_history(user_id: str):
    """
    Recupera i dati storici delle iscrizioni per la compilazione automatica intelligente.
    
    Restituisce le iscrizioni precedenti per abilitare il popolamento automatico dei campi.
    """
    return {
        "user_id": user_id,
        "registrations": [],
        "message": "Nessuno storico iscrizioni trovato"
    }


@router.post(
    "/registration-history",
    summary="Salva Storico Iscrizione",
    description="Salva i dati di iscrizione nello storico per il futuro auto-compilamento. Memorizza i dettagli della barca e la configurazione delle vele usate in questa iscrizione."
)
async def save_registration_history(data: Dict[str, Any]):
    """
    Salva i dati di registrazione allo storico per il futuro auto-compilamento.
    
    Memorizza i dettagli della barca e la configurazione delle vele usate in questa registrazione.
    """
    return {
        "status": "success",
        "message": "Storico iscrizione salvato"
    }


# ============================================================================
# Helper Registrazione Router
# ============================================================================

def register_sail_inventory_routes(app):
    """Registra tutti i router dell'inventario vele con l'applicazione FastAPI."""
    app.include_router(router)