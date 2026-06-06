from supabase import Client
from app.db.session import get_supabase


def add_message(conversation_id: str, role: str, content: str, model_id: str | None = None) -> dict:
    db: Client = get_supabase()
    result = (
        db.table("messages")
        .insert({
            "conversation_id": conversation_id,
            "role": role,
            "content": content,
            "model_id": model_id,
        })
        .execute()
    )
    return result.data[0]


def get_messages(conversation_id: str) -> list[dict]:
    db: Client = get_supabase()
    result = (
        db.table("messages")
        .select("*")
        .eq("conversation_id", conversation_id)
        .order("created_at", desc=False)
        .execute()
    )
    return result.data
