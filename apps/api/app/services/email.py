"""Transactional email delivery.

When SMTP is not configured the message is logged instead of sent so that
local-first installs can still exercise verification and reset flows. The raw
token is never written to the database or returned by the API.
"""
from __future__ import annotations

import logging
import smtplib
from email.message import EmailMessage

from app.core.config import settings

logger = logging.getLogger(__name__)


def smtp_configured() -> bool:
    return bool(settings.smtp_host)


def send_email(*, to: str, subject: str, body: str) -> bool:
    if not smtp_configured():
        logger.warning(
            "SMTP is not configured; email to %s with subject %r was not sent.",
            to,
            subject,
        )
        return False

    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)

    try:
        with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as smtp:
            if settings.smtp_starttls:
                smtp.starttls()
            if settings.smtp_username and settings.smtp_password:
                smtp.login(settings.smtp_username, settings.smtp_password)
            smtp.send_message(message)
        return True
    except (OSError, smtplib.SMTPException):
        logger.exception("Failed to send email to %s", to)
        return False
