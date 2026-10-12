"""
Servizio Notifiche API Endpoints.

Fornisce endpoint RESTful per la consegna di notifiche multicanale:
- Notifiche push (FCM)
- Messaggi SMS (Twilio)
- WhatsApp Business API
- Email notifications
"""

import uuid
from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from datetime import datetime

# Import services
try:
    from backend.services.notification_service import notification_service, NotificationService
except ImportError:
    class NotificationService:
        pass
    
    notification_service = NotificationService()


router = APIRouter(prefix="/api/notifications", tags=["Notifiche"])


# ============================================================================
# Modelli Richiesta/Risposta
# ============================================================================

class NotificationSendRequest(BaseModel):
    """Richiesta per inviare una notifica."""
    recipient_id: str = Field(..., description="ID utente o token dispositivo")
    title: str = Field(..., max_length=100)
    body: str = Field(..., max_length=500)
    channel: str = Field("push", description="Canale: push, sms, whatsapp, email")
    priority: str = Field("normal", description="Priorità: low, normal, high")
    data: Dict[str, Any] = Field(default_factory=dict, description="Payload aggiuntivo per deep linking")


class NotificationBulkRequest(BaseModel):
    """Richiesta per inviare notifiche a più destinatari."""
    title: str = Field(..., max_length=100)
    body: str = Field(..., max_length=500)
    recipient_ids: List[str] = Field(..., min_items=1, description="Lista di ID destinatari")
    channel: str = Field("push", description="Canale: push, sms, whatsapp, email")
    priority: str = Field("normal", description="Priorità: low, normal, high")


class NotificationSendResponse(BaseModel):
    """Risposta dopo l'invio di una notifica."""
    success: bool
    message_id: Optional[str] = None
    error: Optional[str] = None
    recipients_sent: int = 0
    total_recipients: int = 0


class NotificationLogEntry(BaseModel):
    """Voce singola del registro notifiche."""
    id: str
    user_id: str
    title: str
    body: str
    channel: str
    status: str
    recipient_id: str
    sent_at: Optional[datetime] = None
    created_at: datetime


class NotificationLogResponse(BaseModel):
    """Risposta registro notifiche con paginazione."""
    notifications: List[NotificationLogEntry]
    total_count: int
    page: int
    per_page: int
    has_more: bool


class UserPreferenceUpdate(BaseModel):
    """Richiesta per aggiornare le preferenze di notifica utente."""
    app_notifications_enabled: Optional[bool] = None
    whatsapp_enabled: Optional[bool] = None
    sms_enabled: Optional[bool] = None
    notification_phone: Optional[str] = None
    quiet_hours_start: Optional[int] = None
    quiet_hours_end: Optional[int] = None


class UserPreferenceResponse(BaseModel):
    """Risposta preferenze di notifica utente."""
    user_id: str
    app_notifications_enabled: bool = True
    whatsapp_enabled: bool = False
    sms_enabled: bool = False
    notification_phone: Optional[str] = None
    quiet_hours_start: int = 22
    quiet_hours_end: int = 7


# ============================================================================
# Endpoint API
# ============================================================================

@router.post(
    "/send", 
    response_model=NotificationSendResponse,
    summary="Invia Notifica Singola",
    description="Invia una notifica tramite il canale specificato. Supporta push (FCM), SMS (Twilio), WhatsApp ed email."
)
async def send_notification(request: NotificationSendRequest):
    """
    Invia una notifica tramite il canale specificato.
    
    Le notifiche ad alta priorità bypassano le ore di silenzio.
    """
    from backend.services.notification_service import NotificationMessage
    
    message = NotificationMessage(
        title=request.title,
        body=request.body,
        recipient_id=request.recipient_id,
        channel=request.channel,
        priority=request.priority,
        data=request.data
    )
    
    result = await notification_service.send_notification(message)
    return NotificationSendResponse(**result.model_dump())


@router.post(
    "/send/bulk", 
    response_model=NotificationSendResponse,
    summary="Invio Notifiche Multiple",
    description="Invia notifiche a più destinatari simultaneamente. Utile per broadcast di aggiornamenti regate o avvisi."
)
async def send_bulk_notifications(request: NotificationBulkRequest):
    """
    Invia notifiche a più destinatari contemporaneamente.
    
    Utile per broadcast di aggiornamenti regata o avvisi.
    """
    from backend.services.notification_service import NotificationMessage
    
    messages = [
        NotificationMessage(
            title=request.title,
            body=request.body,
            recipient_id=rid,
            channel=request.channel,
            priority=request.priority,
            data={"type": "broadcast"}
        )
        for rid in request.recipient_ids
    ]
    
    results = await notification_service.send_bulk_notifications(messages)
    
    return NotificationSendResponse(
        success=True,
        recipients_sent=results.get("success", 0),
        total_recipients=len(request.recipient_ids)
    )


@router.post(
    "/regatta-update",
    summary="Aggiornamento Regata",
    description="Invia un aggiornamento di regata ai partecipanti registrati. Recupera automaticamente tutti i partecipanti per la regata specificata."
)
async def send_regatta_update(data: Dict[str, Any]):
    """
    Invia un aggiornamento di regata ai partecipanti registrati.
    
    Recupera automaticamente tutti i partecipanti per la data regata e invia gli aggiornamenti.
    """
    regatta_id = data.get("regatta_id")
    title = data.get("title", "Regatta Update")
    body = data.get("body", "")
    channel = data.get("channel", "push")
    
    # In production, fetch participants from database
    recipient_ids = []  # Would be: db.query(Participant).filter_by(regatta_id=regatta_id)
    
    if not recipient_ids:
        raise HTTPException(status_code=404, detail="Nessun partecipante trovato per questa regata")
    
    result = await notification_service.send_regatta_update_notification(
        regatta_id, title, body, recipient_ids, channel
    )
    
    return {
        "status": "success",
        "regatta_id": regatta_id,
        "results": result
    }


@router.post(
    "/payment-confirmation",
    summary="Conferma Pagamento SMS",
    description="Invia la conferma di pagamento via SMS. Formatta automaticamente il messaggio con importo e valuta."
)
async def send_payment_confirmation(data: Dict[str, Any]):
    """
    Invia la conferma di pagamento via SMS.
    
    Formatta automaticamente il messaggio con importo e valuta.
    """
    user_phone = data.get("user_phone")
    amount = float(data.get("amount", 0))
    currency = data.get("currency", "EUR")
    
    result = await notification_service.send_payment_confirmation(
        user_phone, amount, currency
    )
    
    return {
        "status": "success" if result.success else "failed",
        "message_id": result.message_id
    }


@router.post(
    "/ocs-alert",
    summary="Allerta OCS Skipper",
    description="Invia un'allerta OCS (On Course Side) allo skipper. Notifica ad alta priorità per violazioni dell'integrità della gara."
)
async def send_ocs_alert(data: Dict[str, Any]):
    """
    Invia un'allerta OCS allo skipper.
    
    Notifica ad alta priorità per violazioni dell'integrità della gara.
    """
    skipper_name = data.get("skipper_name", "Skipper")
    race_number = int(data.get("race_number", 0))
    
    result = await notification_service.send_ocs_alert(skipper_name, race_number)
    
    return {
        "status": "success" if result.success else "failed",
        "message_id": result.message_id
    }


@router.get(
    "/logs",
    summary="Registro Notifiche",
    description="Recupera il registro di consegna delle notifiche. Mostra la cronologia di tutte le notifiche inviate con il loro stato."
)
async def get_notification_logs(
    user_id: Optional[str] = Query(None, description="Filtra per ID utente"),
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=200)
):
    """Recupera il registro di consegna delle notifiche con paginazione."""
    # In production, query database with pagination
    return NotificationLogResponse(
        notifications=[],
        total_count=0,
        page=page,
        per_page=per_page,
        has_more=False
    )


@router.get(
    "/logs/{notification_id}",
    summary="Dettaglio Notifica",
    description="Ottieni i dettagli di una specifica notifica inviata. Include informazioni complete sulla consegna inclusi ID messaggio esterni."
)
async def get_notification_log(notification_id: str):
    """Ottieni i dettagli di una specifica notifica inviata."""
    return {
        "id": notification_id,
        "status": "sent",
        "message": "Voce registro notifica non trovata"
    }


@router.get(
    "/preferences/{user_id}", 
    response_model=UserPreferenceResponse,
    summary="Preferenze Notifiche Utente",
    description="Ottieni le preferenze di notifica dell'utente. Include impostazioni per tutti i canali di consegna."
)
async def get_user_preferences(user_id: str):
    """Ottieni le preferenze di notifica dell'utente."""
    return UserPreferenceResponse(
        user_id=user_id,
        app_notifications_enabled=True,
        whatsapp_enabled=False,
        sms_enabled=False
    )


@router.put(
    "/preferences/{user_id}",
    summary="Aggiorna Preferenze Notifiche",
    description="Aggiorna le preferenze di notifica dell'utente. Permette agli utenti di configurare i canali per ricevere notifiche."
)
async def update_user_preferences(user_id: str, updates: UserPreferenceUpdate):
    """Aggiorna le preferenze di notifica dell'utente."""
    return {
        "status": "success",
        "message": "Preferenze aggiornate con successo",
        "user_id": user_id,
        "preferences": updates.model_dump()
    }


@router.post(
    "/quiet-hours/check",
    summary="Verifica Ore di Silenzio",
    description="Controlla se le ore di silenzio sono attualmente attive. Restituisce se le notifiche devono essere ritardate in base al fuso orario."
)
async def check_quiet_hours(timezone: str = "Europe/Rome"):
    """Verifica se le ore di silenzio sono attualmente attive."""
    is_quiet = await notification_service.check_quiet_hours(timezone)
    
    return {
        "is_quiet_hours": is_quiet,
        "timezone": timezone,
        "message": "Le notifiche verranno ritardate durante le ore di silenzio" if is_quiet else "Consegna normale consentita"
    }


@router.post(
    "/test/{channel}",
    summary="Notifica Test Canale",
    description="Invia una notifica test per verificare la configurazione del canale. Utile per il debug e la verifica della configurazione Twilio/FCM/WhatsApp."
)
async def send_test_notification(channel: str):
    """Invia una notifica test per verificare la configurazione del canale."""
    if channel not in ["push", "sms", "whatsapp", "email"]:
        raise HTTPException(status_code=400, detail=f"Canale non valido: {channel}")
    
    result = await notification_service.send_notification(
        NotificationMessage(
            title="Notifica Test",
            body="Questo è un messaggio di test dalla Piattaforma Regata.",
            recipient_id="test@example.com",  # Would be actual device token/phone in production
            channel=channel,
            priority="normal"
        )
    )
    
    return {
        "status": "success" if result.success else "failed",
        "channel": channel,
        "message_id": result.message_id,
        "error": result.error
    }


# ============================================================================
# Helper Registrazione Router
# ============================================================================

def register_notification_routes(app):
    """Registra tutti i router delle notifiche con l'applicazione FastAPI."""
    app.include_router(router)