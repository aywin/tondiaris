from fastapi import FastAPI
from app.core.cors import setup_cors
from app.core.exceptions import TondiiarisException, tondiaris_exception_handler
from app.routers import chat, llms, documents, upload

app = FastAPI(
    title="Tondiaris API",
    description="Plateforme IA — Accès, Agents & Academy — Afrique de l'Ouest",
    version="1.0.0",
)

# CORS
setup_cors(app)

# Gestionnaire d'exceptions
app.add_exception_handler(TondiiarisException, tondiaris_exception_handler)

# Routers
app.include_router(chat.router)
app.include_router(llms.router)
app.include_router(documents.router)
app.include_router(upload.router)


@app.get("/")
def root():
    return {"service": "Tondiaris API", "status": "ok", "version": "1.0.0"}


@app.get("/health")
def health():
    return {"status": "ok"}
