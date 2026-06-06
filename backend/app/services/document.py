import json
import io
import re
from dataclasses import dataclass, field

from docx import Document
from docx.shared import Pt, Cm, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.oxml import OxmlElement

from app.manager.llm_router import get_llm_provider
from app.db.repositories.message import get_messages
from app.prompts.system import SECTION_REWRITE_PROMPTS


# ── Config par type de document ──────────────────────────────────────────────

@dataclass
class SectionDef:
    key: str
    label: str

@dataclass
class CoverField:
    key: str
    label: str

@dataclass
class DocConfig:
    id: str
    cover_title: str
    sections: list[SectionDef]
    meta_keys: list[str]
    cover_fields: list[CoverField]
    extraction_prompt: str
    filename_prefix: str


# ── Prompts d'extraction ──────────────────────────────────────────────────────

_RAPPORT_STAGE_PROMPT = """Analyse cette conversation et extrais les informations pour générer un rapport de stage.
Retourne UNIQUEMENT un objet JSON valide, sans markdown, sans explication.
Si une information n'est pas disponible, utilise "À compléter".
Chaque section rédigée doit faire au moins 3 paragraphes séparés par une ligne vide.

JSON à retourner :
{{
  "etudiant": "Prénom Nom de l'étudiant",
  "etablissement": "Nom de l'établissement",
  "filiere": "Filière ou département",
  "entreprise": "Nom de l'entreprise d'accueil",
  "lieu": "Ville, Pays",
  "periode": "Du [date début] au [date fin]",
  "maitre_stage": "Nom du maître de stage",
  "tuteur_pedagogique": "Nom du tuteur pédagogique",
  "titre": "Titre du rapport",
  "introduction": "Introduction générale : contexte, problématique, plan du rapport...",
  "presentation_entreprise": "Chapitre 1 — Présentation de l'organisme d'accueil : historique, structure, activités, stratégie...",
  "contexte_projet": "Chapitre 2 — Contexte et cadre du projet : description du projet, architecture, méthodologie, enjeux stratégiques...",
  "missions": "Chapitre 3 — Missions et activités réalisées : rôle, analyse des besoins, planification, suivi, risques, communication, outils...",
  "bilan_competences": "Chapitre 4 — Bilan du stage : compétences techniques, soft skills, analyse critique, apports personnels et professionnels...",
  "conclusion": "Conclusion générale : synthèse, perspectives, liste des figures, tableaux, références bibliographiques, annexes..."
}}

Conversation :
{conversation}"""

_RAPPORT_PFE_PROMPT = """Analyse cette conversation et extrais les informations pour générer un rapport de Projet de Fin d'Études (PFE).
Retourne UNIQUEMENT un objet JSON valide, sans markdown, sans explication.
Si une information n'est pas disponible, utilise "À compléter".
Chaque section rédigée doit faire au moins 2 paragraphes séparés par une ligne vide.

JSON à retourner :
{{
  "etudiant": "Prénom Nom de l'étudiant",
  "etablissement": "Nom de l'établissement",
  "filiere": "Filière ou spécialité",
  "encadrant_pedagogique": "Nom de l'encadrant pédagogique",
  "encadrant_entreprise": "Nom de l'encadrant en entreprise (si applicable)",
  "annee_academique": "Année académique (ex : 2025-2026)",
  "titre": "Titre du PFE",
  "introduction": "Introduction générale du rapport PFE...",
  "contexte_existant": "Contexte du projet et étude de l'existant (état de l'art, problématique)...",
  "analyse_conception": "Analyse des besoins, modélisation et conception de la solution...",
  "realisation": "Réalisation technique, implémentation et tests...",
  "conclusion": "Conclusion générale et perspectives d'amélioration..."
}}

Conversation :
{conversation}"""

_MEMOIRE_PROMPT = """Analyse cette conversation et extrais les informations pour générer un mémoire académique.
Retourne UNIQUEMENT un objet JSON valide, sans markdown, sans explication.
Si une information n'est pas disponible, utilise "À compléter".
Chaque section rédigée doit faire au moins 2 paragraphes séparés par une ligne vide.

JSON à retourner :
{{
  "etudiant": "Prénom Nom",
  "etablissement": "Nom de l'établissement",
  "filiere": "Filière ou domaine d'étude",
  "directeur_memoire": "Nom du directeur de mémoire",
  "annee_academique": "Année académique",
  "titre": "Titre du mémoire",
  "introduction": "Introduction (contexte, problématique, objectifs, plan du mémoire)...",
  "revue_litterature": "Revue de la littérature et cadre théorique...",
  "methodologie": "Méthodologie de recherche (approche, outils, collecte de données)...",
  "resultats_analyse": "Présentation et analyse des résultats obtenus...",
  "discussion": "Discussion, interprétation et implications des résultats...",
  "conclusion": "Conclusion générale, limites et perspectives de recherche..."
}}

Conversation :
{conversation}"""

_SOUTENANCE_PROMPT = """Analyse cette conversation et extrais les informations pour générer un plan de soutenance.
Retourne UNIQUEMENT un objet JSON valide, sans markdown, sans explication.
Si une information n'est pas disponible, utilise "À compléter".
Chaque section doit être rédigée comme des notes de présentation détaillées (2-3 paragraphes).

JSON à retourner :
{{
  "etudiant": "Prénom Nom",
  "etablissement": "Nom de l'établissement",
  "filiere": "Filière ou spécialité",
  "titre": "Titre du travail présenté",
  "date_soutenance": "Date de soutenance (si connue)",
  "jury": "Membres du jury (si connus)",
  "presentation": "Slide d'ouverture — présentation personnelle et du travail...",
  "contexte_problematique": "Contexte, enjeux et problématique...",
  "objectifs": "Objectifs du travail et résultats attendus...",
  "methodologie": "Démarche adoptée et outils utilisés...",
  "resultats": "Principaux résultats et réalisations...",
  "conclusion_perspectives": "Conclusion, limites et perspectives d'amélioration...",
  "questions_anticipees": "Questions probables du jury et éléments de réponse..."
}}

Conversation :
{conversation}"""

_BUSINESS_PLAN_PROMPT = """Analyse cette conversation et extrais les informations pour générer un business plan.
Retourne UNIQUEMENT un objet JSON valide, sans markdown, sans explication.
Si une information n'est pas disponible, utilise "À compléter".
Chaque section rédigée doit faire au moins 2 paragraphes séparés par une ligne vide.

JSON à retourner :
{{
  "auteur": "Prénom Nom du porteur de projet",
  "entreprise": "Nom de l'entreprise ou du projet",
  "secteur": "Secteur d'activité",
  "lieu": "Ville, Pays",
  "date": "Date de rédaction",
  "titre": "Titre du business plan",
  "resume_executif": "Résumé exécutif : présentation synthétique du projet, de l'opportunité, du modèle économique et des ambitions...",
  "presentation_projet": "Présentation du projet : description détaillée de l'activité, de la vision, de la mission, des produits ou services proposés et de la valeur ajoutée...",
  "etude_marche": "Étude de marché : analyse du marché cible, de la concurrence, des tendances, des opportunités et des risques...",
  "strategie_commerciale": "Stratégie commerciale : positionnement, politique de prix, canaux de distribution, plan marketing et stratégie d'acquisition clients...",
  "plan_operationnel": "Plan opérationnel : organisation de l'entreprise, ressources humaines, processus de production ou de prestation, partenaires clés et moyens techniques...",
  "plan_financier": "Plan financier : prévisions de chiffre d'affaires, budget prévisionnel, besoins de financement, seuil de rentabilité et projections sur 3 ans...",
  "conclusion": "Conclusion : synthèse des atouts du projet, perspectives de développement et appel à l'action..."
}}

Conversation :
{conversation}"""


# ── Registre des configs ──────────────────────────────────────────────────────

DOC_CONFIGS: dict[str, DocConfig] = {
    "rapport_de_stage": DocConfig(
        id="rapport_de_stage",
        cover_title="RAPPORT DE STAGE",
        sections=[
            SectionDef("introduction",           "Introduction générale"),
            SectionDef("presentation_entreprise","Chapitre 1 : Présentation de l'organisme d'accueil"),
            SectionDef("contexte_projet",        "Chapitre 2 : Contexte et cadre du projet"),
            SectionDef("missions",               "Chapitre 3 : Missions et activités réalisées"),
            SectionDef("bilan_competences",      "Chapitre 4 : Bilan du stage et compétences acquises"),
            SectionDef("conclusion",             "Conclusion générale"),
        ],
        meta_keys=["etudiant","etablissement","filiere","entreprise","lieu","periode","maitre_stage","tuteur_pedagogique","titre"],
        cover_fields=[
            CoverField("etudiant",           "Réalisé par"),
            CoverField("entreprise",         "Entreprise d'accueil"),
            CoverField("lieu",               "Lieu"),
            CoverField("periode",            "Période de stage"),
            CoverField("maitre_stage",       "Maître de stage"),
            CoverField("tuteur_pedagogique", "Tuteur pédagogique"),
        ],
        extraction_prompt=_RAPPORT_STAGE_PROMPT,
        filename_prefix="rapport_de_stage",
    ),
    "rapport_pfe": DocConfig(
        id="rapport_pfe",
        cover_title="RAPPORT DE PROJET DE FIN D'ÉTUDES",
        sections=[
            SectionDef("introduction",      "I. Introduction générale"),
            SectionDef("contexte_existant", "II. Contexte et étude de l'existant"),
            SectionDef("analyse_conception","III. Analyse et conception"),
            SectionDef("realisation",       "IV. Réalisation et implémentation"),
            SectionDef("conclusion",        "V. Conclusion générale"),
        ],
        meta_keys=["etudiant","etablissement","filiere","encadrant_pedagogique","encadrant_entreprise","annee_academique","titre"],
        cover_fields=[
            CoverField("etudiant",              "Réalisé par"),
            CoverField("etablissement",         "Établissement"),
            CoverField("filiere",               "Filière"),
            CoverField("encadrant_pedagogique", "Encadrant pédagogique"),
            CoverField("encadrant_entreprise",  "Encadrant entreprise"),
            CoverField("annee_academique",      "Année académique"),
        ],
        extraction_prompt=_RAPPORT_PFE_PROMPT,
        filename_prefix="rapport_pfe",
    ),
    "memoire": DocConfig(
        id="memoire",
        cover_title="MÉMOIRE",
        sections=[
            SectionDef("introduction",       "I. Introduction"),
            SectionDef("revue_litterature",  "II. Revue de la littérature"),
            SectionDef("methodologie",       "III. Méthodologie"),
            SectionDef("resultats_analyse",  "IV. Résultats et analyse"),
            SectionDef("discussion",         "V. Discussion"),
            SectionDef("conclusion",         "VI. Conclusion"),
        ],
        meta_keys=["etudiant","etablissement","filiere","directeur_memoire","annee_academique","titre"],
        cover_fields=[
            CoverField("etudiant",          "Réalisé par"),
            CoverField("etablissement",     "Établissement"),
            CoverField("filiere",           "Filière"),
            CoverField("directeur_memoire", "Directeur de mémoire"),
            CoverField("annee_academique",  "Année académique"),
        ],
        extraction_prompt=_MEMOIRE_PROMPT,
        filename_prefix="memoire",
    ),
    "soutenance": DocConfig(
        id="soutenance",
        cover_title="PLAN DE SOUTENANCE",
        sections=[
            SectionDef("presentation",             "1. Présentation"),
            SectionDef("contexte_problematique",   "2. Contexte et problématique"),
            SectionDef("objectifs",                "3. Objectifs"),
            SectionDef("methodologie",             "4. Méthodologie"),
            SectionDef("resultats",                "5. Résultats"),
            SectionDef("conclusion_perspectives",  "6. Conclusion et perspectives"),
            SectionDef("questions_anticipees",     "7. Questions anticipées"),
        ],
        meta_keys=["etudiant","etablissement","filiere","titre","date_soutenance","jury"],
        cover_fields=[
            CoverField("etudiant",        "Présenté par"),
            CoverField("etablissement",   "Établissement"),
            CoverField("filiere",         "Filière"),
            CoverField("date_soutenance", "Date de soutenance"),
            CoverField("jury",            "Jury"),
        ],
        extraction_prompt=_SOUTENANCE_PROMPT,
        filename_prefix="soutenance",
    ),
    "business_plan": DocConfig(
        id="business_plan",
        cover_title="BUSINESS PLAN",
        sections=[
            SectionDef("resume_executif",       "Résumé exécutif"),
            SectionDef("presentation_projet",   "Présentation du projet"),
            SectionDef("etude_marche",          "Étude de marché"),
            SectionDef("strategie_commerciale", "Stratégie commerciale"),
            SectionDef("plan_operationnel",     "Plan opérationnel"),
            SectionDef("plan_financier",        "Plan financier"),
            SectionDef("conclusion",            "Conclusion"),
        ],
        meta_keys=["auteur","entreprise","secteur","lieu","date","titre"],
        cover_fields=[
            CoverField("auteur",     "Rédigé par"),
            CoverField("entreprise", "Entreprise / Projet"),
            CoverField("secteur",    "Secteur d'activité"),
            CoverField("date",       "Date"),
        ],
        extraction_prompt=_BUSINESS_PLAN_PROMPT,
        filename_prefix="business_plan",
    ),
}


# ── Extraction ────────────────────────────────────────────────────────────────

async def extract_doc_data(conversation_id: str, llm_id: str, model_id: str, doc_type: str) -> dict:
    config = DOC_CONFIGS.get(doc_type)
    if not config:
        raise ValueError(f"Type de document inconnu : {doc_type}")

    messages = get_messages(conversation_id)
    conversation_text = "\n".join(
        f"{m['role'].upper()} : {m['content']}" for m in messages
    )

    provider = get_llm_provider(llm_id)
    raw = await provider.complete(
        messages=[{"role": "user", "content": config.extraction_prompt.format(conversation=conversation_text)}],
        model_id=model_id,
    )

    raw = re.sub(r"```json\s*", "", raw)
    raw = re.sub(r"```\s*", "", raw)
    return json.loads(raw.strip())


# ── Réécriture de section ─────────────────────────────────────────────────────

async def rewrite_section(content: str, action: str, llm_id: str, model_id: str) -> str:
    prompt_template = SECTION_REWRITE_PROMPTS.get(action)
    if not prompt_template:
        raise ValueError(f"Action inconnue : {action}")

    provider = get_llm_provider(llm_id)
    result = await provider.complete(
        messages=[{"role": "user", "content": prompt_template.format(content=content)}],
        model_id=model_id,
    )
    return result.strip()


# ── Couleurs par type de document ────────────────────────────────────────────

_DOC_COLORS: dict[str, tuple[int, int, int]] = {
    "rapport_de_stage": (0x16, 0x65, 0x34),
    "rapport_pfe":      (0x43, 0x38, 0xCA),
    "memoire":          (0xB4, 0x53, 0x09),
    "soutenance":       (0x7C, 0x3A, 0xED),
    "business_plan":    (0x0F, 0x4C, 0x81),
}

def _doc_color(doc_type: str) -> RGBColor:
    r, g, b = _DOC_COLORS.get(doc_type, (0x16, 0x65, 0x34))
    return RGBColor(r, g, b)


# ── Nettoyage et parsing du contenu ──────────────────────────────────────────

_RE_HEADING_MD   = re.compile(r'^#{1,6}\s+', re.MULTILINE)
_RE_BOLD         = re.compile(r'\*\*(.+?)\*\*')
_RE_ITALIC       = re.compile(r'\*(.+?)\*')
_RE_LINK         = re.compile(r'\[([^\]]+)\]\([^)]+\)')
_RE_HTML_TAG     = re.compile(r'<[^>]+>')
_RE_HRULE        = re.compile(r'^[-*_]{3,}\s*$', re.MULTILINE)
_RE_SUBHEADING   = re.compile(r'^(\d+[\.\d]*|[IVXivx]+)\.\s+\S')  # "2.1.", "I.", "IV."
_RE_BULLET       = re.compile(r'^\s*[-*•]\s+')


def _normalize_str(s: str) -> str:
    return re.sub(r'[^\w]', '', s.lower()).strip()


def _strip_raw_markdown(text: str) -> str:
    """Nettoie les artefacts markdown non rendus."""
    text = _RE_HTML_TAG.sub('', text)
    text = _RE_HEADING_MD.sub('', text)
    text = _RE_HRULE.sub('', text)
    text = _RE_LINK.sub(r'\1', text)
    return text


class _Seg:
    __slots__ = ("kind", "text")
    def __init__(self, kind: str, text: str):
        self.kind = kind   # "h2" | "para" | "bullet"
        self.text = text


def _is_placeholder(text: str) -> bool:
    import unicodedata
    t = text.strip().lower()
    t = unicodedata.normalize("NFKD", t).encode("ascii", "ignore").decode()
    t = t.rstrip(".…").strip()
    return not t or t == "a completer"


def _parse_content(raw: str, section_title: str) -> list[_Seg]:
    """
    Convertit le texte brut en segments typés pour python-docx.
    Supprime le premier paragraphe s'il duplique le titre de section.
    """
    if not raw or _is_placeholder(raw):
        return []

    text = _strip_raw_markdown(raw)
    blocks = [b.strip() for b in text.split("\n\n") if b.strip()]

    # Supprimer doublon titre
    title_norm = _normalize_str(section_title)
    if blocks and title_norm:
        first_norm = _normalize_str(blocks[0])
        if first_norm == title_norm or (
            len(title_norm) > 8
            and first_norm.startswith(title_norm[:min(len(title_norm), 30)])
        ):
            blocks = blocks[1:]

    segments: list[_Seg] = []
    for block in blocks:
        lines = [l.strip() for l in block.split("\n") if l.strip()]
        for line in lines:
            if _RE_SUBHEADING.match(line):
                segments.append(_Seg("h2", line))
            elif _RE_BULLET.match(line):
                segments.append(_Seg("bullet", _RE_BULLET.sub('', line)))
            else:
                segments.append(_Seg("para", line))

    return segments


def _add_inline(para, text: str) -> None:
    """Ajoute du texte avec rendu inline bold/italic via des runs."""
    # Découper sur **gras** et *italique*
    pattern = re.compile(r'(\*\*(.+?)\*\*|\*(.+?)\*)')
    cursor = 0
    for m in pattern.finditer(text):
        # texte avant
        if m.start() > cursor:
            para.add_run(text[cursor:m.start()])
        full = m.group(0)
        if full.startswith('**'):
            run = para.add_run(m.group(2))
            run.bold = True
        else:
            run = para.add_run(m.group(3))
            run.italic = True
        cursor = m.end()
    if cursor < len(text):
        para.add_run(text[cursor:])


# ── Construction DOCX ─────────────────────────────────────────────────────────

def _make_field(para, instruction: str, *, dirty: bool = False) -> None:
    """Insert a Word calculated field (PAGE, NUMPAGES, TOC…) into a paragraph."""
    run = para.add_run()
    fc = OxmlElement("w:fldChar")
    fc.set(qn("w:fldCharType"), "begin")
    if dirty:
        fc.set(qn("w:dirty"), "true")
    run._r.append(fc)

    run2 = para.add_run()
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = f" {instruction} "
    run2._r.append(instr)

    run3 = para.add_run()
    fc2 = OxmlElement("w:fldChar")
    fc2.set(qn("w:fldCharType"), "end")
    run3._r.append(fc2)


def _add_toc(doc: Document, color: RGBColor) -> None:
    """Insert a native Word TOC that auto-refreshes when the file opens."""
    # "Sommaire" heading
    h = doc.add_heading("Sommaire", level=1)
    for run in h.runs:
        run.font.color.rgb = color

    # TOC field paragraph
    para = doc.add_paragraph()
    # Remove the default empty run python-docx adds
    for r in para.runs:
        r._r.getparent().remove(r._r)

    # TOC \o "1-3" \h = hyperlinks, \z = hide in Web view, \u = use outline level
    _make_field(para, r'TOC \o "1-3" \h \z \u', dirty=True)


def _add_footer_page_numbers(doc: Document) -> None:
    """Add centred 'Page X / Y' footer using Word field chars."""
    section = doc.sections[0]
    footer  = section.footer
    para    = footer.paragraphs[0]
    para.alignment = WD_ALIGN_PARAGRAPH.CENTER
    # Clear any default empty run
    for r in para.runs:
        r._r.getparent().remove(r._r)

    def grey_run(text: str):
        run = para.add_run(text)
        run.font.size = Pt(9)
        run.font.color.rgb = RGBColor(0xAA, 0xAA, 0xAA)
        return run

    grey_run("Page ")
    _make_field(para, "PAGE")
    grey_run(" / ")
    _make_field(para, "NUMPAGES")


def _add_cover_page(doc: Document, data: dict, config: DocConfig, doc_type: str) -> None:
    color = _doc_color(doc_type)

    etablissement = data.get("etablissement", "")
    if not etablissement:
        etablissement = data.get("entreprise", "")  # business_plan fallback
    if etablissement and etablissement != "À compléter":
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run(etablissement.upper())
        run.bold = True
        run.font.size = Pt(13)

    filiere = data.get("filiere", data.get("secteur", ""))
    if filiere and filiere != "À compléter":
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run(filiere)
        run.font.size = Pt(11)
        run.font.color.rgb = RGBColor(0x55, 0x55, 0x55)

    for _ in range(4):
        doc.add_paragraph()

    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run(config.cover_title)
    run.bold = True
    run.font.size = Pt(20)
    run.font.color.rgb = color

    titre = data.get("titre", "")
    if titre and titre != "À compléter":
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        run = p.add_run(titre)
        run.bold = True
        run.italic = True
        run.font.size = Pt(13)

    for _ in range(4):
        doc.add_paragraph()

    for cf in config.cover_fields:
        value = data.get(cf.key, "À compléter")
        if value and value != "À compléter":
            p = doc.add_paragraph()
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT
            run = p.add_run(f"{cf.label} : ")
            run.bold = True
            run.font.size = Pt(11)
            run2 = p.add_run(value)
            run2.font.size = Pt(11)


def build_docx(data: dict, doc_type: str = "rapport_de_stage") -> bytes:
    config = DOC_CONFIGS.get(doc_type, DOC_CONFIGS["rapport_de_stage"])
    color  = _doc_color(doc_type)

    doc = Document()

    for sec in doc.sections:
        sec.top_margin    = Cm(2.5)
        sec.bottom_margin = Cm(2.5)
        sec.left_margin   = Cm(3.0)
        sec.right_margin  = Cm(2.5)

    normal = doc.styles["Normal"]
    normal.font.name = "Calibri"
    normal.font.size = Pt(11)

    _add_footer_page_numbers(doc)
    _add_cover_page(doc, data, config, doc_type)
    doc.add_page_break()

    # ── Sommaire (native Word TOC — recalculated on open) ──
    _add_toc(doc, color)
    doc.add_page_break()

    # ── Sections ──
    for s in config.sections:
        # Titre de section (Heading 1)
        h = doc.add_heading(s.label, level=1)
        for run in h.runs:
            run.font.color.rgb = color

        raw = data.get(s.key, "À compléter")
        segments = _parse_content(raw, s.label)

        if not segments:
            p = doc.add_paragraph("À compléter.")
            p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        else:
            for seg in segments:
                if seg.kind == "h2":
                    sh = doc.add_heading(seg.text, level=2)
                    for run in sh.runs:
                        run.font.color.rgb = RGBColor(0x44, 0x44, 0x44)
                elif seg.kind == "bullet":
                    p = doc.add_paragraph(style="List Bullet")
                    _add_inline(p, seg.text)
                    p.paragraph_format.space_after = Pt(3)
                else:
                    p = doc.add_paragraph()
                    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
                    p.paragraph_format.space_after = Pt(6)
                    p.paragraph_format.first_line_indent = Cm(0.5)
                    _add_inline(p, seg.text)

        doc.add_page_break()

    buf = io.BytesIO()
    doc.save(buf)
    buf.seek(0)
    return buf.read()
