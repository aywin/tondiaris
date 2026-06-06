from supabase import Client
from app.db.session import get_supabase


def get_or_create_document(conversation_id: str, doc_type: str) -> dict:
    db: Client = get_supabase()
    result = (
        db.table("documents")
        .select("*")
        .eq("conversation_id", conversation_id)
        .eq("doc_type", doc_type)
        .execute()
    )
    if result.data:
        return result.data[0]
    result = (
        db.table("documents")
        .insert({"conversation_id": conversation_id, "doc_type": doc_type})
        .execute()
    )
    return result.data[0]


def get_document_with_sections(conversation_id: str, doc_type: str) -> dict | None:
    db: Client = get_supabase()
    doc_result = (
        db.table("documents")
        .select("*")
        .eq("conversation_id", conversation_id)
        .eq("doc_type", doc_type)
        .execute()
    )
    if not doc_result.data:
        return None
    doc = doc_result.data[0]
    sections_result = (
        db.table("document_sections")
        .select("*")
        .eq("document_id", doc["id"])
        .order("position")
        .execute()
    )
    doc["sections"] = sections_result.data
    return doc


def upsert_section(document_id: str, key: str, title: str, content: str, position: int = 0) -> dict:
    db: Client = get_supabase()
    result = (
        db.table("document_sections")
        .upsert(
            {
                "document_id": document_id,
                "key": key,
                "title": title,
                "content": content,
                "position": position,
            },
            on_conflict="document_id,key",
        )
        .execute()
    )
    return result.data[0]


def update_meta(document_id: str, meta: dict) -> None:
    db: Client = get_supabase()
    db.table("documents").update({"meta": meta}).eq("id", document_id).execute()


def delete_sections(document_id: str) -> None:
    db: Client = get_supabase()
    db.table("document_sections").delete().eq("document_id", document_id).execute()
