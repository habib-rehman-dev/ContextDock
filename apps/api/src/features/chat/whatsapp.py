import hashlib
import hmac
import logging

import httpx

from api.src.core.config import get_settings

settings = get_settings()
logger = logging.getLogger("clinic.whatsapp")

# Fail fast with a clear message if the token is missing
if not settings.WHATSAPP_TOKEN:
    raise ValueError("WHATSAPP_TOKEN is not set in the environment")

MAX_TEXT_LENGTH = 4000   # WhatsApp text messages are limited to 4096 characters


def verify_signature(raw_body: bytes, header: str | None, app_secret: str) -> bool:
    """Meta signs every webhook: header 'X-Hub-Signature-256: sha256=<hmac of the raw body>'.
    We recompute it with our app secret. A forged request can't produce a matching value."""
    if not header or not header.startswith("sha256="):
        return False
    expected = hmac.new(app_secret.encode(), raw_body, hashlib.sha256).hexdigest()
    # compare_digest avoids timing attacks
    return hmac.compare_digest(expected, header.removeprefix("sha256="))


async def send_whatsapp_message(phone_id: str, to: str, text: str) -> None:
    """Send a plain text message. Never raises: it runs in background tasks, where an
    exception would vanish silently, so we log it instead."""
    url = f"https://graph.facebook.com/{settings.WHATSAPP_API_VERSION}/{phone_id}/messages"
    headers = {"Authorization": f"Bearer {settings.WHATSAPP_TOKEN}"}
    body = {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": to,
        "type": "text",
        "text": {"body": text[:MAX_TEXT_LENGTH]},
    }
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            response = await client.post(url, headers=headers, json=body)
            response.raise_for_status()
    except httpx.HTTPStatusError as e:
        logger.error("WhatsApp send failed (%s): %s", e.response.status_code, e.response.text)
    except httpx.HTTPError as e:
        logger.error("WhatsApp send failed: %s", e)