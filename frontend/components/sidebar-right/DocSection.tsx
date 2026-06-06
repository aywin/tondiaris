"use client";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useChatStore } from "@/store/chatStore";

interface Props {
  sectionKey: string;
  title: string;
  content: string;
  streaming: boolean;
  accentColor: string;
  onUpdate: (key: string, content: string) => void;
}

function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9À-ɏ]/g, "").trim();
}

function isPlaceholder(text: string): boolean {
  const t = text.trim().toLowerCase()
    .replace(/[àâä]/g, "a").replace(/[éèêë]/g, "e")
    .replace(/[\.…]+$/, "").trim();
  return !t || t === "a completer";
}

function toHtml(text: string, sectionTitle?: string): string {
  if (!text || isPlaceholder(text)) return "";

  let t = text;

  // 1. Supprimer balises HTML résiduelles
  t = t.replace(/<[^>]+>/g, "");
  // 2. Supprimer titres markdown
  t = t.replace(/^#{1,6}\s+/gm, "");
  // 3. Supprimer séparateurs horizontaux
  t = t.replace(/^[-*_]{3,}\s*$/gm, "");
  // 4. Supprimer puces de liste AVANT le traitement italic (évite la capture croisée * bullet + * italic)
  t = t.replace(/^\s*[-*•]\s+/gm, "");
  // 5. Gras d'abord (** > *)
  t = t.replace(/\*\*([\s\S]+?)\*\*/g, "<strong>$1</strong>");
  // 6. Italic — seulement après le gras pour éviter la capture croisée
  t = t.replace(/\*([^*\s][^*]*?[^*\s])\*/g, "<em>$1</em>");
  // 7. Liens [texte](url) → texte seul
  t = t.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");

  const paragraphs = t.split("\n\n").map(p => p.trim()).filter(Boolean);

  // Supprimer le premier paragraphe s'il duplique le titre de section
  if (sectionTitle && paragraphs.length > 0) {
    const titleNorm = normalize(sectionTitle);
    const firstNorm = normalize(paragraphs[0].replace(/<[^>]+>/g, ""));
    if (
      firstNorm === titleNorm ||
      (titleNorm.length > 8 && firstNorm.startsWith(titleNorm.slice(0, Math.min(titleNorm.length, 30))))
    ) {
      paragraphs.shift();
    }
  }

  return paragraphs.map(p => `<p>${p}</p>`).join("");
}

const ACTIONS = [
  { id: "reformuler",  label: "Reformuler" },
  { id: "développer", label: "Développer" },
  { id: "raccourcir", label: "Raccourcir" },
] as const;

type ActionId = typeof ACTIONS[number]["id"];

export default function DocSection({ sectionKey, title, content, streaming, accentColor, onUpdate }: Props) {
  const { selectedLlmId, selectedModelId } = useChatStore();
  const [hovered,   setHovered]   = useState(false);
  const [rewriting, setRewriting] = useState<ActionId | null>(null);

  // ── Ref pour éviter la stale closure de Tiptap (issue #2403) ─────────────
  // useEditor mémorise le premier onUpdate et ne le met jamais à jour.
  // On stocke toujours la dernière version dans un ref et on branche via editor.on().
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({
        placeholder: "À compléter — discute dans le chat ou clique pour écrire.",
      }),
    ],
    content: toHtml(content, title),
    editable: !streaming && !rewriting,
    immediatelyRender: false,
    // PAS de onUpdate ici — géré via editor.on() ci-dessous
  });

  // ── Brancher l'événement update directement sur l'instance editor ────────
  useEffect(() => {
    if (!editor) return;
    const handler = () => {
      onUpdateRef.current(sectionKey, editor.getText({ blockSeparator: "\n\n" }));
    };
    editor.on("update", handler);
    return () => { editor.off("update", handler); };
  }, [editor, sectionKey]);

  // ── Mettre à jour le contenu de l'éditeur quand content prop change ──────
  useEffect(() => {
    if (!editor) return;
    const html = toHtml(content, title);
    if (editor.getHTML() !== html) {
      editor.commands.setContent(html, { emitUpdate: false });
    }
  }, [content]); // eslint-disable-line react-hooks/exhaustive-deps — title stable par section

  // ── Mettre à jour l'état editable ────────────────────────────────────────
  useEffect(() => {
    if (!editor) return;
    editor.setEditable(!streaming && !rewriting);
  }, [streaming, rewriting, editor]);

  async function handleAction(action: ActionId) {
    const currentContent = editor?.getText({ blockSeparator: "\n\n" }) ?? content;
    if (!currentContent.trim() || rewriting || streaming) return;

    setRewriting(action);
    try {
      const res = await fetch("/backend/api/documents/section/rewrite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: currentContent,
          action,
          llm_id:   selectedLlmId,
          model_id: selectedModelId,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({})) as { detail?: string };
        throw new Error(err.detail ?? `Erreur ${res.status}`);
      }
      const { content: newContent } = await res.json() as { content: string };
      onUpdateRef.current(sectionKey, newContent);
      editor?.commands.setContent(toHtml(newContent), { emitUpdate: false });
    } catch (e) {
      console.error("[rewrite]", e instanceof Error ? e.message : e);
    } finally {
      setRewriting(null);
    }
  }

  const isEmpty = !content || isPlaceholder(content);

  return (
    <div
      className="fade-up"
      style={{ marginBottom: 32, position: "relative" }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {hovered && !streaming && (
        <div style={{
          position: "absolute", left: -20, top: 0,
          width: 3, height: "100%",
          background: isEmpty ? "var(--accent)" : accentColor,
          borderRadius: 2, opacity: 0.7,
          animation: "borderFill 0.25s ease",
        }} />
      )}

      <h2 style={{
        fontFamily: "var(--font-doc)", fontSize: "12pt", fontWeight: 700,
        color: accentColor,
        borderBottom: `1px solid ${accentColor}22`,
        paddingBottom: 6, marginBottom: 10,
        transition: "color 0.2s, border-color 0.2s",
      }}>
        {title}
      </h2>

      {isEmpty && !streaming && (
        <div style={{
          background: "var(--accent-light)", border: "1px solid var(--accent)",
          borderRadius: 6, padding: "6px 10px", marginBottom: 8,
          fontSize: "9pt", color: "var(--accent)", fontFamily: "var(--font-ui)",
          display: "flex", alignItems: "center", gap: 6,
        }}>
          ✏️ À compléter — discute dans le chat ou clique ici pour écrire.
        </div>
      )}

      <div style={{ position: "relative" }}>
        <EditorContent editor={editor} className="doc-body" />

        {rewriting && (
          <div style={{
            position: "absolute", inset: 0, background: "rgba(255,255,255,0.8)",
            display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
            borderRadius: 4,
          }}>
            <Loader2 size={14} className="animate-spin" color={accentColor} />
            <span style={{ fontSize: 12, color: "var(--text-secondary)", fontFamily: "var(--font-ui)" }}>
              {rewriting === "reformuler" ? "Reformulation…"
                : rewriting === "développer" ? "Développement…"
                : "Raccourcissement…"}
            </span>
          </div>
        )}
      </div>

      {hovered && !streaming && !rewriting && (
        <div style={{
          position: "absolute", top: 0, right: 0,
          display: "flex", gap: 3,
          background: "#fff", border: "1px solid var(--border)",
          borderRadius: 6, padding: "3px 6px",
          boxShadow: "0 2px 10px rgba(0,0,0,0.1)",
          zIndex: 20, animation: "fadeUp 0.15s ease",
        }}>
          {ACTIONS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => handleAction(id)}
              style={{
                fontSize: 10, padding: "2px 8px", borderRadius: 4,
                border: "1px solid var(--border)", background: "var(--bg-app)",
                cursor: "pointer", color: "var(--text-secondary)",
                fontFamily: "var(--font-ui)", transition: "background 0.1s, color 0.1s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = accentColor;
                e.currentTarget.style.color = "#fff";
                e.currentTarget.style.borderColor = accentColor;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = "var(--bg-app)";
                e.currentTarget.style.color = "var(--text-secondary)";
                e.currentTarget.style.borderColor = "var(--border)";
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
