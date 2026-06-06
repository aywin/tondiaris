import json
import asyncio

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import Response, StreamingResponse
from pydantic import BaseModel

from app.services.document import (
    DOC_CONFIGS,
    extract_doc_data,
    rewrite_section,
    build_docx,
)
from app.db.repositories import document as doc_repo

router = APIRouter(prefix="/api/documents", tags=["documents"])


# ── Schémas ───────────────────────────────────────────────────────────────────

class DocumentRequest(BaseModel):
    conversation_id: str
    llm_id: str
    model_id: str


class ExportRequest(BaseModel):
    data: dict
    doc_type: str = "rapport_de_stage"


class SectionRewriteRequest(BaseModel):
    content: str
    action: str          # "reformuler" | "développer" | "raccourcir"
    llm_id: str
    model_id: str


class SectionUpdateRequest(BaseModel):
    conversation_id: str
    title: str
    content: str
    position: int = 0


# ── Helper : url-slug → config key ───────────────────────────────────────────

def _slug_to_key(slug: str) -> str:
    """'rapport-pfe' → 'rapport_pfe'"""
    return slug.replace("-", "_")


# ── Routes génériques ─────────────────────────────────────────────────────────

@router.get("/{doc_type}/state")
async def get_document_state(
    doc_type: str,
    conversation_id: str = Query(...),
):
    """Retourne l'état sauvegardé du document (sections + meta) ou {exists: false}."""
    key = _slug_to_key(doc_type)
    try:
        doc = doc_repo.get_document_with_sections(conversation_id, key)
    except Exception:
        return {"exists": False}
    if not doc or not doc.get("sections"):
        return {"exists": False}
    return {
        "exists": True,
        "meta": doc.get("meta", {}),
        "sections": [
            {"key": s["key"], "title": s["title"], "content": s["content"]}
            for s in doc["sections"]
        ],
    }


@router.patch("/{doc_type}/sections/{section_key}")
async def update_section(doc_type: str, section_key: str, body: SectionUpdateRequest):
    """Persiste la mise à jour d'une section en base."""
    key = _slug_to_key(doc_type)
    try:
        doc = doc_repo.get_or_create_document(body.conversation_id, key)
        doc_repo.upsert_section(doc["id"], section_key, body.title, body.content, body.position)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    return {"ok": True}


@router.post("/{doc_type}/stream")
async def stream_document(doc_type: str, body: DocumentRequest):
    """SSE — génère le document section par section et le persiste en DB."""
    key = _slug_to_key(doc_type)
    config = DOC_CONFIGS.get(key)
    if not config:
        raise HTTPException(status_code=404, detail=f"Type de document inconnu : {doc_type}")

    async def generate():
        try:
            data = await extract_doc_data(
                body.conversation_id, body.llm_id, body.model_id, key
            )
        except Exception as e:
            yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"
            return

        meta = {k: data.get(k, "À compléter") for k in config.meta_keys}
        yield f"data: {json.dumps({'type': 'meta', 'data': meta})}\n\n"

        # Persist document + clear old sections
        doc_id: str | None = None
        try:
            doc = doc_repo.get_or_create_document(body.conversation_id, key)
            doc_id = doc["id"]
            doc_repo.update_meta(doc_id, meta)
            doc_repo.delete_sections(doc_id)
        except Exception:
            pass

        for i, s in enumerate(config.sections):
            await asyncio.sleep(0.05)
            content = data.get(s.key, "À compléter")
            yield f"data: {json.dumps({'type': 'section', 'key': s.key, 'title': s.label, 'content': content})}\n\n"

            if doc_id:
                try:
                    doc_repo.upsert_section(doc_id, s.key, s.label, content, i)
                except Exception:
                    pass

        yield 'data: {"type": "done"}\n\n'

    return StreamingResponse(
        generate(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


@router.post("/{doc_type}/export")
async def export_document(doc_type: str, body: ExportRequest):
    """Génère le .docx à partir des données transmises."""
    key = _slug_to_key(doc_type)
    config = DOC_CONFIGS.get(key)
    if not config:
        raise HTTPException(status_code=404, detail=f"Type de document inconnu : {doc_type}")

    try:
        docx_bytes = build_docx(body.data, key)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

    etudiant = body.data.get("etudiant", body.data.get("auteur", "document")).replace(" ", "_")
    filename = f"{config.filename_prefix}_{etudiant}.docx"

    return Response(
        content=docx_bytes,
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


# ── Réécriture de section ─────────────────────────────────────────────────────

@router.post("/section/rewrite")
async def rewrite(body: SectionRewriteRequest):
    """Reformule, développe ou raccourcit une section via le LLM."""
    valid_actions = ("reformuler", "développer", "raccourcir")
    if body.action not in valid_actions:
        raise HTTPException(status_code=400, detail=f"Action invalide. Valeurs acceptées : {valid_actions}")
    if not body.content.strip():
        raise HTTPException(status_code=400, detail="Le contenu ne peut pas être vide.")

    try:
        result = await rewrite_section(body.content, body.action, body.llm_id, body.model_id)
    except Exception as e:
        raise HTTPException(status_code=502, detail=str(e))

    return {"content": result}
