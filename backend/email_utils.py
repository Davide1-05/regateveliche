"""Invio email via SMTP (in sviluppo: Mailcatcher, interfaccia su http://localhost:1080)."""
import logging
import smtplib
from email.message import EmailMessage

from backend.config import get_settings

logger = logging.getLogger("sail.email")


def send_email(to: str, subject: str, text: str) -> None:
    """
    Invia un'email di solo testo. Pensata per BackgroundTasks: gli errori vengono
    registrati nei log (senza il contenuto, che può contenere link segreti) e non
    interrompono la richiesta.
    """
    settings = get_settings()
    msg = EmailMessage()
    msg["From"] = settings.MAIL_FROM
    msg["To"] = to
    msg["Subject"] = subject
    msg.set_content(text)

    try:
        with smtplib.SMTP(settings.MAIL_SERVER, settings.MAIL_PORT, timeout=10) as smtp:
            if settings.MAIL_USE_TLS:
                smtp.starttls()
            if settings.MAIL_USERNAME and settings.MAIL_PASSWORD:
                smtp.login(settings.MAIL_USERNAME, settings.MAIL_PASSWORD)
            smtp.send_message(msg)
    except Exception:
        logger.exception("Invio email fallito (oggetto: %s)", subject)
