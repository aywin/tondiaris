import io
from pathlib import Path

from app.manager.llm_router import get_llm_provider
from app.db.repositories import message as msg_repo
from app.prompts.system import FILE_ANALYSIS_PROMPT


# ── Extraction de texte ───────────────────────────────────────────────────────

def _extract_text_txt(content: bytes) -> str:
    return content.decode("utf-8", errors="replace")


def _extract_text_docx(content: bytes) -> str:
    from docx import Document
    doc = Document(io.BytesIO(content))
    paragraphs = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
    return "\n\n".join(paragraphs)


def _extract_text_pdf(content: bytes) -> str:
    from pypdf import PdfReader
    reader = PdfReader(io.BytesIO(content))
    pages = []
    for page in reader.pages:
        text = page.extract_text() or ""
        if text.strip():
            pages.append(text.strip())
    return "\n\n".join(pages)


def extract_text(filename: str, content: bytes) -> str:
    ext = Path(filename).suffix.lower()
    if ext == ".pdf":
        return _extract_text_pdf(content)
    elif ext in (".docx", ".doc"):
        return _extract_text_docx(content)
    elif ext in (".txt", ".md"):
        return _extract_text_txt(content)
    else:
        # Tentative UTF-8 pour les autres formats texte
        try:
            return content.decode("utf-8", errors="replace")
        except Exception:
            raise ValueError(f"Format de fichier non supporté : {ext}")


# ── Analyse par le LLM ────────────────────────────────────────────────────────

MAX_CONTENT_CHARS = 12_000  # ~3k tokens, pour ne pas dépasser le contexte


async def analyse_file(
    filename: str,
    raw_text: str,
    conversation_id: str,
    llm_id: str,
    model_id: str,
) -> str:
    """
    Demande au LLM d'analyser le contenu extrait du fichier,
    enregistre les deux messages dans la conversation,
    et retourne l'analyse.
    """
    truncated = raw_text[:MAX_CONTENT_CHARS]
    if len(raw_text) > MAX_CONTENT_CHARS:
        truncated += "\n\n[... contenu tronqué pour la longueur ...]"

    prompt = FILE_ANALYSIS_PROMPT.format(filename=filename, content=truncated)

    provider = get_llm_provider(llm_id)
    analysis = await provider.complete(
        messages=[{"role": "user", "content": prompt}],
        model_id=model_id,
    )
    analysis = analysis.strip()

    # Enregistrer dans la conversation comme échange naturel
    msg_repo.add_message(
        conversation_id,
        "user",
        f"[Fichier joint : {filename}]",
    )
    msg_repo.add_message(
        conversation_id,
        "assistant",
        f"J'ai analysé le fichier **{filename}**. Voici ce que j'en retiens :\n\n{analysis}",
        model_id,
    )

    return analysis
