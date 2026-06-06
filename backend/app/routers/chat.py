from fastapi import APIRouter
from fastapi.responses import StreamingResponse
from app.schemas.chat import ChatRequest, ConversationOut, ConversationWithMessages
from app.services.chat import stream_chat, get_conversation_with_messages
from app.db.repositories.conversation import list_conversations, delete_conversation

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.post("/stream")
async def chat_stream(body: ChatRequest):
    """Endpoint SSE — streame la réponse token par token."""
    return StreamingResponse(
        stream_chat(
            message=body.message,
            conversation_id=body.conversation_id,
            llm_id=body.llm_id,
            model_id=body.model_id,
            document_context=body.document_context,
        ),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
        },
    )


@router.get("/conversations", response_model=list[ConversationOut])
def get_conversations():
    """Liste toutes les conversations, triées par date de mise à jour."""
    return list_conversations()


@router.get("/conversations/{conversation_id}", response_model=ConversationWithMessages)
async def get_conversation(conversation_id: str):
    """Retourne une conversation avec tous ses messages."""
    return await get_conversation_with_messages(conversation_id)


@router.delete("/conversations/{conversation_id}")
def remove_conversation(conversation_id: str):
    """Supprime une conversation et tous ses messages."""
    delete_conversation(conversation_id)
    return {"deleted": conversation_id}
