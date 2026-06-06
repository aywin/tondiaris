import json
import re
from typing import AsyncGenerator
from app.manager.llm_router import get_llm_provider
from app.db.repositories import conversation as conv_repo
from app.db.repositories import message as msg_repo
from app.prompts.system import CHAT_SYSTEM_PROMPT, TITLE_GENERATION_PROMPT, DOCUMENT_CONTEXT_PROMPT
from app.core.exceptions import ConversationNotFoundException, LLMException
from app.schemas.chat import DocumentContext


# ── Détection d'artifact ──────────────────────────────────────────────────────

_ARTIFACT_TOOLS: dict[str, list[str]] = {
    "rapport_pfe": [
        "rapport pfe", "pfe", "projet de fin d'études", "projet de fin d'etudes",
        "projet final", "rapport de fin d'études", "rapport de fin d'etudes",
        "fin d'études", "fin d'etudes",
    ],
    "rapport_de_stage": [
        "rapport de stage", "rapport stage", "stage en entreprise",
        "rapport de fin de stage",
    ],
    "memoire": [
        "mémoire", "memoire", "mémoire de master", "mémoire de licence",
        "mémoire de fin", "tfe", "travail de fin d'études",
    ],
    "soutenance": [
        "soutenance", "présentation orale", "plan de soutenance",
        "diaporama", "support de soutenance",
    ],
    "business_plan": [
        "business plan", "plan d'affaire", "plan d'activité", "plan de financement",
        "plan d'entreprise",
    ],
}

_GENERATE_VERBS = [
    "génère", "génerer", "générer",
    "rédige", "rédiger",
    "crée", "créer",
    "écris", "écrire",
    "fais", "faire",
    "produis", "produire",
    "lance", "démarre", "commence",
    "construis", "construire",
    "prépare", "préparer",
    "aide", "aider",
    "donne", "donnes", "donnez",
    "propose", "proposes", "proposez",
    "montre", "montres", "montrez",
    "présente", "présentes", "présentez",
    "fais-moi", "fais moi",
    "élabore", "développe",
    "structure", "organise",
    "ébauche", "esquisse",
    "suggère", "suggérer",
]

_PUSH_TO_DOC_PHRASES = [
    # inclure …
    "inclue au document", "inclue le au document", "inclue la au document",
    "inclue-le au document", "inclue-la au document",
    "inclue cela au document", "inclue tout au document", "inclue ça au document",
    "inclus au document", "inclus-le au document",
    "inclus cela au document", "inclus tout au document",
    "inclu cela au document", "inclu tout au document", "inclu ça au document",
    "inclure au document",
    # mettre …
    "mets dans le document", "mets-le dans le document", "mets le dans le document",
    "mets ça dans le document", "mets ca dans le document",
    "mets la dans le document", "mets-la dans le document",
    "mets tout dans le document", "mets tout cela dans le document",
    "mets cela dans le document", "mets ça dans le document",
    "mettre dans le document",
    # ajouter …
    "ajoute au document", "ajoute-le au document", "ajoute le au document",
    "ajoute la au document", "ajoute ça au document",
    "ajoute cela au document", "ajoute tout au document",
    "ajouter au document",
    # envoyer / coller / copier …
    "envoie dans le document", "envoie-le dans le document",
    "envoie le dans le document", "envoie ça dans le document",
    "envoie cela dans le document",
    "colle dans le document", "copie dans le document",
    # intégrer …
    "intègre au document", "intègre-le au document", "integre au document",
    "intégrer au document", "intègre cela au document", "intègre tout au document",
    # panneau / artifact / artefact
    "mets dans le panneau", "envoie dans le panneau",
    "dans l'artifact", "dans le sidebar", "dans l'artefact",
    "dans le document",
    "l'inclure dans le document", "l'inclure au document",
    "mets dans l'artefact", "mets dans l artefact",
    # variantes génériques avec "au document"
    "cela au document", "tout cela au document", "ça au document",
    "ca au document", "ceci au document",
]

_OPEN_DOCUMENT_TOOL: dict = {
    "name": "open_document",
    "description": "Ouvre le panneau document pour générer ou modifier un document académique/professionnel",
    "parameters": {
        "type": "object",
        "properties": {
            "doc_type": {
                "type": "string",
                "enum": ["rapport_de_stage", "rapport_pfe", "memoire", "soutenance", "business_plan"],
                "description": "Type de document à générer",
            },
            "action": {
                "type": "string",
                "enum": ["open", "generate"],
                "description": "open = ouvrir le panneau, generate = générer immédiatement",
            },
        },
        "required": ["doc_type", "action"],
    },
}

_TOOL_LABELS: dict[str, str] = {
    "rapport_de_stage": "Rapport de stage",
    "rapport_pfe":      "Rapport PFE",
    "memoire":          "Mémoire",
    "soutenance":       "Plan de soutenance",
    "business_plan":    "Business plan",
}


def _detect_artifact(
    message: str,
    history: list[dict],
    has_document_context: bool = False,
) -> tuple[str, str] | None:
    lower = message.lower()

    # Passe 0 : push-to-doc
    if any(phrase in lower for phrase in _PUSH_TO_DOC_PHRASES):
        if history:
            context = " ".join(m["content"].lower() for m in history[-12:])
            for tool, keywords in _ARTIFACT_TOOLS.items():
                if any(kw in context for kw in keywords):
                    # Document already open → use chat section tags (no full rebuild)
                    # Document not open  → full rebuild via /documents stream endpoint
                    return tool, "push" if has_document_context else "generate"
        return None

    has_verb = any(v in lower for v in _GENERATE_VERBS)

    # Passe 1 : message courant
    for tool, keywords in _ARTIFACT_TOOLS.items():
        if any(kw in lower for kw in keywords):
            return tool, "generate" if has_verb else "open"

    # Passe 2 : contexte
    if has_verb and history:
        context = " ".join(m["content"].lower() for m in history[-8:])
        for tool, keywords in _ARTIFACT_TOOLS.items():
            if any(kw in context for kw in keywords):
                return tool, "generate"

    return None


# ── Tag section parsing ───────────────────────────────────────────────────────

# Accepte closing tag avec ou sans clé : [/SECTION], [/SECTION_PROPOSAL], [/SECTION_PROPOSAL:key]
_TAG_PATTERN = re.compile(
    r'\[SECTION(_PROPOSAL|_QUESTION)?:([\w,]+)\](.*?)\[/SECTION(?:_PROPOSAL|_QUESTION)?(?::[\w,]+)?\]',
    re.DOTALL,
)

# Separate patterns used by the inline streaming parser
_OPEN_TAG_RE  = re.compile(r'\[SECTION(_PROPOSAL|_QUESTION)?:([\w,]+)\]')
_CLOSE_TAG_RE = re.compile(r'\[/SECTION(?:_PROPOSAL|_QUESTION)?(?::[^\]]+)?\]')

def _strip_markdown(text: str) -> str:
    """
    Retire le balisage Markdown et HTML superflu du contenu de section,
    en gardant le texte brut propre (sans *, #, <span>, etc.).
    """
    # Supprimer les balises HTML (color spans, etc.)
    text = re.sub(r'<[^>]+>', '', text)
    # Titres Markdown → texte seul
    text = re.sub(r'^#{1,6}\s+', '', text, flags=re.MULTILINE)
    # Gras/italic (**text**, *text*, __text__, _text_)
    text = re.sub(r'\*{1,3}(.+?)\*{1,3}', r'\1', text)
    text = re.sub(r'_{1,2}(.+?)_{1,2}', r'\1', text)
    # Lignes horizontales
    text = re.sub(r'^[-*_]{3,}\s*$', '', text, flags=re.MULTILINE)
    # Puces de liste (- item / * item)
    text = re.sub(r'^\s*[-*•]\s+', '', text, flags=re.MULTILINE)
    # Liens Markdown [texte](url) → texte
    text = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', text)
    # Nettoyer les lignes vides multiples
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


def _parse_section_tags(text: str) -> tuple[str, list[dict]]:
    """
    Extrait les tags de section du texte de l'IA.
    Retourne (texte_propre_pour_chat, liste_d_events).
    """
    events: list[dict] = []

    for m in _TAG_PATTERN.finditer(text):
        variant = m.group(1) or ""        # "", "_PROPOSAL", "_QUESTION"
        keys_raw = m.group(2)             # "introduction" ou "key1,key2"
        content  = m.group(3).strip()

        if variant == "_QUESTION":
            keys = [k.strip() for k in keys_raw.split(",")]
            events.append({"type": "section_question", "keys": keys, "question": content})
        elif variant == "_PROPOSAL":
            events.append({"type": "section_proposal", "key": keys_raw.strip(), "content": content})
        else:
            events.append({"type": "section_update", "key": keys_raw.strip(), "content": content})

    # Texte du chat : supprimer les tags ET leur contenu
    clean = _TAG_PATTERN.sub("", text).strip()
    clean = re.sub(r'\n{3,}', '\n\n', clean).strip()

    return clean, events


# ── Inline streaming parser ───────────────────────────────────────────────────

from typing import AsyncGenerator as _AG

async def _inline_parse(provider_gen: _AG[str, None]) -> _AG[tuple, None]:
    """
    Consumes the raw provider token stream and yields (event_type, data) tuples:
      ("artifact", raw_sse_line)   — pre-formatted function-call event, pass through as-is
      ("chunk",    text)           — chat text to display
      ("section_update",   dict)  — {"key": ..., "content": ...}
      ("section_proposal", dict)  — {"key": ..., "content": ...}
      ("section_question", dict)  — {"keys": [...], "question": ...}

    Tags are detected inline as tokens arrive; section content is yielded the moment
    the closing tag is received, enabling real-time parallel document updates.
    """
    pending     = ""    # unprocessed text waiting for more tokens
    section_buf = ""    # accumulates content inside an open section tag
    in_section  = False
    section_key = ""
    section_type = ""   # "update" | "proposal" | "question"

    async for token in provider_gen:
        # Provider-level pre-formatted SSE events (e.g. function-call artifact)
        if token.startswith("data: "):
            yield ("artifact", token)
            continue

        pending += token

        # Drain the pending buffer as much as possible before waiting for more tokens
        while True:
            if not in_section:
                m = _OPEN_TAG_RE.search(pending)
                if m:
                    # Emit text before the tag as chat
                    if pending[:m.start()]:
                        yield ("chunk", pending[:m.start()])
                    # Decode tag variant
                    variant = m.group(1) or ""
                    keys_raw = m.group(2)
                    section_type = (
                        "question" if variant == "_QUESTION" else
                        "proposal" if variant == "_PROPOSAL" else
                        "update"
                    )
                    section_key = keys_raw.strip()
                    in_section  = True
                    section_buf = ""
                    pending     = pending[m.end():]
                    # Loop: might have more tags or text in pending
                else:
                    # No complete opening tag — hold a potential partial tag suffix
                    last_b = pending.rfind("[")
                    if last_b >= 0:
                        suffix = pending[last_b:]
                        if "]" not in suffix and len(suffix) <= 60:
                            if pending[:last_b]:
                                yield ("chunk", pending[:last_b])
                            pending = suffix
                        else:
                            # Not a tag or too long — safe to emit all
                            yield ("chunk", pending)
                            pending = ""
                    else:
                        yield ("chunk", pending)
                        pending = ""
                    break   # wait for next token
            else:
                m = _CLOSE_TAG_RE.search(pending)
                if m:
                    section_buf += pending[:m.start()]
                    pending      = pending[m.end():]
                    content      = section_buf.strip()
                    if section_type == "question":
                        keys = [k.strip() for k in section_key.split(",")]
                        yield ("section_question", {"keys": keys, "question": content})
                    elif section_type == "proposal":
                        yield ("section_proposal", {"key": section_key, "content": content})
                    else:
                        yield ("section_update", {"key": section_key, "content": content})
                    in_section  = False
                    section_buf = ""
                    # Loop: remaining pending might contain chat text or another tag
                else:
                    # No closing tag yet — hold potential partial closing-tag suffix
                    last_b = pending.rfind("[")
                    if last_b >= 0:
                        suffix = pending[last_b:]
                        if "]" not in suffix and len(suffix) <= 60:
                            section_buf += pending[:last_b]
                            pending      = suffix
                        else:
                            section_buf += pending
                            pending      = ""
                    else:
                        section_buf += pending
                        pending      = ""
                    break   # wait for next token

    # Stream ended — flush whatever remains
    if in_section and section_buf:
        # Incomplete section tag at end-of-stream: emit best effort
        content = section_buf.strip()
        if section_type == "question":
            keys = [k.strip() for k in section_key.split(",")]
            yield ("section_question", {"keys": keys, "question": content})
        elif section_type == "proposal":
            yield ("section_proposal", {"key": section_key, "content": content})
        else:
            yield ("section_update", {"key": section_key, "content": content})
    elif not in_section and pending:
        yield ("chunk", pending)


# ── Construction du prompt système ───────────────────────────────────────────

def _build_system_prompt(
    artifact:         tuple[str, str] | None,
    is_push:          bool,
    document_context: DocumentContext | None,
) -> str:
    base = CHAT_SYSTEM_PROMPT

    # Contexte document ouvert → comportement collaboratif
    if document_context and document_context.sections:
        tool_label = _TOOL_LABELS.get(document_context.tool, document_context.tool)
        section_keys = ", ".join(s.key for s in document_context.sections)

        lines = []
        for s in document_context.sections:
            if s.filled and s.content:
                preview = s.content[:150].replace("\n", " ")
                lines.append(f'- [RÉDIGÉE] {s.key} : "{s.title}" → "{preview}…"')
            else:
                lines.append(f'- [VIDE]    {s.key} : "{s.title}"')
        sections_summary = "\n".join(lines)

        base = base + DOCUMENT_CONTEXT_PROMPT.format(
            tool_label=tool_label,
            sections_summary=sections_summary,
            section_keys=section_keys,
        )

    # Instruction selon l'action détectée
    if artifact:
        _, action = artifact
        label = _TOOL_LABELS.get(artifact[0], "document")

        if action == "push":
            if document_context and document_context.sections:
                section_keys = ", ".join(s.key for s in document_context.sections)
                base += (
                    f"\n\n[INSTRUCTION SYSTÈME — PRIORITÉ ABSOLUE : L'utilisateur veut que le contenu "
                    f"soit injecté dans le document « {label} » ouvert dans le panneau. "
                    "Commence par UNE phrase courte dans le chat "
                    "(ex: 'Je mets le contenu dans chaque section.'). "
                    "Ensuite, pour CHAQUE section concernée, émets le tag approprié : "
                    "[SECTION:key]contenu[/SECTION] pour les sections vides, "
                    "[SECTION_PROPOSAL:key]contenu[/SECTION_PROPOSAL] pour les sections déjà remplies. "
                    f"Keys valides : {section_keys}. "
                    "INTERDIT d'écrire le contenu en dehors des tags. "
                    "INTERDIT d'utiliser [DOCUMENT_UPDATE] ou tout autre tag inventé.]"
                )
            else:
                base += (
                    f"\n\n[INSTRUCTION SYSTÈME — PRIORITÉ ABSOLUE : L'utilisateur demande d'injecter "
                    f"dans le document « {label} ». Le document se reconstruit dans le panneau droit. "
                    "Réponds avec UNE SEULE PHRASE courte de confirmation. Rien d'autre.]"
                )

        elif action == "generate":
            base += (
                f"\n\n[INSTRUCTION SYSTÈME — PRIORITÉ ABSOLUE : Le « {label} » est en cours de "
                "génération dans le panneau droit. Ta réponse dans le chat doit être TRÈS COURTE "
                "(1-2 phrases). Confirme que le document se construit à droite. "
                "N'écris PAS le contenu ici.]"
            )

    return base


# ── Détection de la section cible pour l'injection directe ───────────────────

def _detect_injection_target(
    lower_msg: str,
    sections: list,
) -> str | None:
    """
    Retourne la clé de section si l'utilisateur la désigne clairement dans son message.
    Exemple : "mets ça dans l'introduction" → "introduction"
    """
    for section in sections:
        key_words  = [w for w in section.key.lower().split("_") if len(w) > 3]
        title_words = [w for w in section.title.lower().split() if len(w) > 3]
        if any(c in lower_msg for c in key_words + title_words):
            return section.key
    return None


# ── Service principal ─────────────────────────────────────────────────────────

async def stream_chat(
    message:          str,
    conversation_id:  str | None,
    llm_id:           str,
    model_id:         str,
    document_context: DocumentContext | None = None,
) -> AsyncGenerator[str, None]:
    provider = get_llm_provider(llm_id)

    if conversation_id is None:
        conv = conv_repo.create_conversation(llm_id=llm_id, model_id=model_id)
        conversation_id = conv["id"]
        is_new = True
    else:
        conv = conv_repo.get_conversation(conversation_id)
        if not conv:
            raise ConversationNotFoundException(conversation_id)
        is_new = False

    msg_repo.add_message(conversation_id, "user", message)

    history = msg_repo.get_messages(conversation_id)
    messages_for_llm = [{"role": m["role"], "content": m["content"]} for m in history]

    lower_msg = message.lower()
    is_push   = any(phrase in lower_msg for phrase in _PUSH_TO_DOC_PHRASES)

    yield f"data: {{\"conversation_id\": \"{conversation_id}\"}}\n\n"

    # ── Injection directe : prend le dernier message IA tel quel ─────────────
    if is_push and document_context and document_context.sections:
        last_ai = next(
            (m for m in reversed(history[:-1]) if m["role"] == "assistant"),
            None,
        )
        if last_ai and len(last_ai["content"].strip()) > 50:
            target_key = _detect_injection_target(lower_msg, document_context.sections)
            # Si pas de section explicite mais une seule section vide → l'utiliser
            if not target_key:
                empty = [s for s in document_context.sections if not s.filled]
                if len(empty) == 1:
                    target_key = empty[0].key

            if target_key:
                section_title = next(
                    (s.title for s in document_context.sections if s.key == target_key),
                    target_key,
                )
                confirmation = f"Contenu injecté dans **{section_title}**."
                yield f"data: {json.dumps({'chunk': confirmation})}\n\n"
                yield f"data: {json.dumps({'type': 'section_update', 'key': target_key, 'content': last_ai['content']})}\n\n"
                msg_repo.add_message(conversation_id, "assistant", confirmation, model_id)
                yield "data: [DONE]\n\n"
                return

    # Push case: derive artifact from the open document context for the system prompt
    push_artifact = None
    if is_push and document_context and document_context.sections:
        push_artifact = (document_context.tool, "push")

    system_prompt = _build_system_prompt(push_artifact, is_push, document_context)

    chat_text = ""   # clean chat content accumulated for DB storage

    try:
        provider_gen = provider.stream(
            messages=messages_for_llm,
            model_id=model_id,
            system_prompt=system_prompt,
            tools=[_OPEN_DOCUMENT_TOOL],
        )
        async for event_type, data in _inline_parse(provider_gen):
            if event_type == "artifact":
                yield data   # pre-formatted SSE line, pass through unchanged
            elif event_type == "chunk":
                chat_text += data
                yield f"data: {json.dumps({'chunk': data})}\n\n"
            elif event_type == "section_question":
                yield f"data: {json.dumps({'type': 'section_question', 'keys': data['keys'], 'question': data['question']})}\n\n"
            else:
                # section_update or section_proposal
                yield f"data: {json.dumps({'type': event_type, 'key': data['key'], 'content': data['content']})}\n\n"
    except LLMException as e:
        yield f"data: {json.dumps({'type': 'error', 'message': str(e)})}\n\n"
        yield "data: [DONE]\n\n"
        return

    msg_repo.add_message(conversation_id, "assistant", chat_text, model_id)

    # Titre automatique
    if is_new:
        try:
            title_prompt = TITLE_GENERATION_PROMPT.format(message=message[:500])
            title = await provider.complete(
                messages=[{"role": "user", "content": title_prompt}],
                model_id=model_id,
            )
            title = title.strip()[:80]
            conv_repo.update_conversation_title(conversation_id, title)
            yield f"data: {{\"title\": \"{title.replace(chr(34), '')}\"}}\n\n"
        except Exception:
            pass

    yield "data: [DONE]\n\n"


async def get_conversation_with_messages(conversation_id: str) -> dict:
    conv = conv_repo.get_conversation(conversation_id)
    if not conv:
        raise ConversationNotFoundException(conversation_id)
    messages = msg_repo.get_messages(conversation_id)
    return {**conv, "messages": messages}
