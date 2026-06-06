from fastapi import APIRouter, HTTPException, UploadFile, File, Form

from app.services.upload import extract_text, analyse_file

router = APIRouter(prefix="/api/upload", tags=["upload"])

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".doc", ".txt", ".md"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 Mo


@router.post("")
async def upload_file(
    file: UploadFile = File(...),
    conversation_id: str = Form(...),
    llm_id: str = Form(...),
    model_id: str = Form(...),
):
    """
    Reçoit un fichier, extrait son texte, le fait analyser par le LLM
    et enregistre le résultat dans la conversation.
    """
    filename = file.filename or "fichier"
    ext = "." + filename.rsplit(".", 1)[-1].lower() if "." in filename else ""

    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=415,
            detail=f"Format non supporté. Formats acceptés : {', '.join(ALLOWED_EXTENSIONS)}",
        )

    content = await file.read()

    if len(content) > MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="Fichier trop volumineux (max 10 Mo).")

    try:
        raw_text = extract_text(filename, content)
    except ValueError as e:
        raise HTTPException(status_code=415, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=422, detail=f"Impossible de lire le fichier : {e}")

    if not raw_text.strip():
        raise HTTPException(status_code=422, detail="Le fichier ne contient pas de texte extractible.")

    try:
        analysis = await analyse_file(filename, raw_text, conversation_id, llm_id, model_id)
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"Erreur lors de l'analyse : {e}")

    return {
        "filename": filename,
        "chars_extracted": len(raw_text),
        "analysis": analysis,
    }
