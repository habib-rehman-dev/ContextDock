import asyncio
import json
import logging
from collections import OrderedDict, defaultdict
from dataclasses import dataclass

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Request
from fastapi.responses import PlainTextResponse
from langgraph.graph.state import CompiledStateGraph

from api.src.agent.chat_service import ChatReply, reset_conversation, run_chat_turn
from api.src.core.config import get_settings
from api.src.features.chat.whatsapp import send_whatsapp_message, verify_signature

settings = get_settings()
logger = logging.getLogger("clinic.whatsapp")
router = APIRouter()

# Digits-only numbers allowed to talk to the bot. Empty set = everyone.
ALLOWED_SENDERS = {s.strip() for s in settings.WHATSAPP_ALLOWED_SENDERS.split(",") if s.strip()}

# Message types we silently ignore (a "reaction" is someone adding a 👍, not a message)
IGNORED_TYPES = {"reaction"}


# ---------------------------------------------------------------- helpers

class SeenMessages:
    """Meta can deliver the same message twice. Remember the last N ids.
    (In-memory: fine for ONE server process. With several workers, use Redis/Postgres.)"""

    def __init__(self, max_size: int = 5000) -> None:
        self._ids: OrderedDict[str, None] = OrderedDict()
        self._max_size = max_size

    def seen_before(self, message_id: str) -> bool:
        if message_id in self._ids:
            return True
        self._ids[message_id] = None
        if len(self._ids) > self._max_size:
            self._ids.popitem(last=False)      # forget the oldest
        return False


seen = SeenMessages()

# One lock per sender: if a patient sends two messages quickly, they are processed one
# after the other (asyncio locks are first-come-first-served), never at the same time.
sender_locks: defaultdict[str, asyncio.Lock] = defaultdict(asyncio.Lock)


@dataclass
class IncomingMessage:
    message_id: str
    sender: str        # digits only, e.g. "923001015768". Trusted: comes from Meta, not from the text.
    phone_id: str      # OUR WhatsApp number's id, needed to send the reply
    msg_type: str      # "text", "image", "audio", ...
    text: str


def parse_incoming(payload: dict) -> list[IncomingMessage]:
    """Meta's payload is deeply nested and can hold several messages, or none at all
    (delivery/read receipts arrive here too). Flatten it into a simple list."""
    found: list[IncomingMessage] = []
    for entry in payload.get("entry", []):
        for change in entry.get("changes", []):
            value = change.get("value", {})
            phone_id = value.get("metadata", {}).get("phone_number_id") or settings.WHATSAPP_PHONE_ID
            for msg in value.get("messages") or []:
                found.append(
                    IncomingMessage(
                        message_id=msg.get("id", ""),
                        sender=msg.get("from", ""),
                        phone_id=phone_id,
                        msg_type=msg.get("type", ""),
                        text=(msg.get("text") or {}).get("body", ""),
                    )
                )
    return found


def format_for_whatsapp(reply: ChatReply) -> str:
    """WhatsApp formatting: *bold*, _italic_."""
    if reply.kind == "confirmation":
        return (
            "⚠️ *Please confirm*\n\n"
            f"{reply.text}\n\n"
            "Reply *YES* to confirm, or tell me what you'd like to change."
        )
    return reply.text


# ---------------------------------------------------------------- the background worker

async def process_message(graph: CompiledStateGraph, msg: IncomingMessage) -> None:
    """Runs AFTER we already answered Meta with 200 OK."""
    async with sender_locks[msg.sender]:
        try:
            # We only understand text for now
            if msg.msg_type != "text":
                if msg.msg_type not in IGNORED_TYPES:
                    await send_whatsapp_message(
                        msg.phone_id, msg.sender,
                        "I can only read text messages for now. Please type your message.",
                    )
                return

            text = msg.text.strip()
            if not text:
                return

            # Escape hatch if a conversation ever gets stuck
            if text.lower() == "/reset":
                await reset_conversation(graph, msg.sender)
                await send_whatsapp_message(msg.phone_id, msg.sender, "Conversation reset. How can I help you?")
                return

            # THE MAIN CALL: message -> graph -> reply (or confirmation question)
            reply = await run_chat_turn(graph, msg.sender, text)
            await send_whatsapp_message(msg.phone_id, msg.sender, format_for_whatsapp(reply))

        except Exception:
            # Background tasks fail silently, so log the full traceback and tell the patient
            logger.exception("Failed to process message %s from %s", msg.message_id, msg.sender)
            await send_whatsapp_message(
                msg.phone_id, msg.sender,
                "Sorry, something went wrong on our side. Please try again in a moment.",
            )


# ---------------------------------------------------------------- the two endpoints

@router.get("/webhook")
async def verify_webhook(
    mode: str | None = Query(None, alias="hub.mode"),
    token: str | None = Query(None, alias="hub.verify_token"),
    challenge: str | None = Query(None, alias="hub.challenge"),
):
    """Called ONCE by Meta when you save the webhook URL in the dashboard.
    We must echo the challenge back if the verify token matches ours."""
    if mode == "subscribe" and challenge and token == settings.WHATSAPP_WEBHOOK_SECRET:
        return PlainTextResponse(challenge)
    raise HTTPException(status_code=403, detail="Verification failed")


@router.post("/webhook")
async def receive_webhook(request: Request, background_tasks: BackgroundTasks):
    """Called by Meta for EVERY event. Answer fast (Meta retries slow/failed calls)."""
    raw = await request.body()   # the signature is computed over the exact raw bytes

    # 1) Is this really Meta?
    if settings.WHATSAPP_APP_SECRET:
        if not verify_signature(raw, request.headers.get("X-Hub-Signature-256"), settings.WHATSAPP_APP_SECRET):
            raise HTTPException(status_code=403, detail="Invalid signature")
    else:
        logger.warning("WHATSAPP_APP_SECRET is not set: webhook signatures are NOT being verified!")

    try:
        payload = json.loads(raw)
    except ValueError:
        return {"status": "ignored"}

    # 2) Filter, then hand each message to a background task
    graph: CompiledStateGraph = request.app.state.graph
    for msg in parse_incoming(payload):
        if ALLOWED_SENDERS and msg.sender not in ALLOWED_SENDERS:
            continue
        if msg.message_id and seen.seen_before(msg.message_id):
            continue
        background_tasks.add_task(process_message, graph, msg)

    return {"status": "ok"}