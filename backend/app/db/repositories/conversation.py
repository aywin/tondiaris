from supabase import Client
from app.db.session import get_supabase


def create_conversation(llm_id: str, model_id: str, title: str = "Nouvelle conversation") -> dict:
    db: Client = get_supabase()
    result = (
        db.table("conversations")
        .insert({"title": title, "llm_id": llm_id, "model_id": model_id})
        .execute()
    )
    return result.data[0]


def get_conversation(conversation_id: str) -> dict | None:
    db: Client = get_supabase()
    result = (
        db.table("conversations")
        .select("*")
        .eq("id", conversation_id)
        .single()
        .execute()
    )
    return result.data


def list_conversations(limit: int = 50) -> list[dict]:
    db: Client = get_supabase()
    result = (
        db.table("conversations")
        .select("*")
        .order("updated_at", desc=True)
        .limit(limit)
        .execute()
    )
    return result.data


def update_conversation_title(conversation_id: str, title: str) -> dict:
    db: Client = get_supabase()
    result = (
        db.table("conversations")
        .update({"title": title})
        .eq("id", conversation_id)
        .execute()
    )
    return result.data[0]


def delete_conversation(conversation_id: str) -> None:
    db: Client = get_supabase()
    db.table("conversations").delete().eq("id", conversation_id).execute()
