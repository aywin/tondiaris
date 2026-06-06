"use client";
import { useState, useRef, useEffect, useCallback } from "react";
import { FileText, Download, Loader2, RefreshCw, X, Palette } from "lucide-react";
import { useChatStore } from "@/store/chatStore";
import DocPreview from "./DocPreview";
import { getDocConfig, toolToSlug } from "@/lib/docTypes";
import { api } from "@/lib/api";

interface Props {
  conversationId: string | null;
  tool: string;
  autoGenerate: boolean;
  onClose: () => void;
}

type State = "idle" | "loading" | "streaming" | "ready" | "exporting" | "error";

// ── Palette de couleurs disponibles ──────────────────────────────────────────

const COLOR_PALETTE = [
  { hex: "#166534", label: "Forêt"   },
  { hex: "#4338CA", label: "Indigo"  },
  { hex: "#B45309", label: "Ambre"   },
  { hex: "#7C3AED", label: "Violet"  },
  { hex: "#0F4C81", label: "Marine"  },
  { hex: "#334155", label: "Ardoise" },
  { hex: "#BE185D", label: "Rose"    },
  { hex: "#0E7490", label: "Cyan"    },
];

function loadAccentColor(conversationId: string, tool: string, defaultColor: string): string {
  try {
    return localStorage.getItem(`tondiaris:color:${conversationId}:${tool}`) ?? defaultColor;
  } catch { return defaultColor; }
}

function saveAccentColor(conversationId: string, tool: string, color: string) {
  try { localStorage.setItem(`tondiaris:color:${conversationId}:${tool}`, color); } catch { /* noop */ }
}

export default function SidebarRight({ conversationId, tool, autoGenerate, onClose }: Props) {
  const {
    selectedLlmId, selectedModelId,
    docSections, setDocSections, updateDocSection,
    rebuildDocumentSignal,
  } = useChatStore();

  const config = getDocConfig(tool);
  const slug   = toolToSlug(tool);

  const [state,       setState]       = useState<State>("loading");
  const [meta,        setMeta]        = useState<Record<string, string> | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [accentColor, setAccentColor] = useState<string>(config.color);
  const [showPalette, setShowPalette] = useState(false);

  const hasAutoStarted    = useRef(false);
  const prevRebuildSignal = useRef(0);

  // ── Charger couleur et état sauvegardés au montage ────────────────────────
  useEffect(() => {
    if (conversationId) {
      setAccentColor(loadAccentColor(conversationId, tool, config.color));
    }

    if (!conversationId) { setState("idle"); return; }

    api.documents.getState(tool, conversationId)
      .then((saved) => {
        if (saved.exists && saved.sections && saved.sections.length > 0) {
          setDocSections(saved.sections, tool);
          if (saved.meta) setMeta(saved.meta);
          setState("ready");
        } else if (autoGenerate && !hasAutoStarted.current) {
          hasAutoStarted.current = true;
          buildDocument();
        } else {
          setState("idle");
        }
      })
      .catch(() => {
        if (autoGenerate && !hasAutoStarted.current) {
          hasAutoStarted.current = true;
          buildDocument();
        } else {
          setState("idle");
        }
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId, tool]);

  // ── Écouter le signal rebuild ─────────────────────────────────────────────
  useEffect(() => {
    if (rebuildDocumentSignal > 0 && rebuildDocumentSignal !== prevRebuildSignal.current) {
      prevRebuildSignal.current = rebuildDocumentSignal;
      if (conversationId) buildDocument();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rebuildDocumentSignal]);

  // ── Fermer palette au clic extérieur ─────────────────────────────────────
  useEffect(() => {
    if (!showPalette) return;
    function handleClick() { setShowPalette(false); }
    document.addEventListener("click", handleClick);
    return () => document.removeEventListener("click", handleClick);
  }, [showPalette]);

  // ── Persister section en DB ───────────────────────────────────────────────
  const persistSection = useCallback(
    (key: string, title: string, content: string, position: number) => {
      if (!conversationId) return;
      api.documents
        .updateSection(tool, key, { conversation_id: conversationId, title, content, position })
        .catch(() => {});
    },
    [conversationId, tool]
  );

  function updateSection(key: string, content: string) {
    updateDocSection(key, content);
    const idx   = docSections.findIndex((s) => s.key === key);
    const title = docSections.find((s) => s.key === key)?.title ?? key;
    persistSection(key, title, content, idx);
  }

  function handleColorChange(color: string) {
    setAccentColor(color);
    if (conversationId) saveAccentColor(conversationId, tool, color);
    setShowPalette(false);
  }

  async function buildDocument() {
    if (!conversationId) return;
    setState("streaming");
    setMeta(null);
    setDocSections([], tool);

    const res = await fetch(`/backend/api/documents/${slug}/stream`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ conversation_id: conversationId, llm_id: selectedLlmId, model_id: selectedModelId }),
    });

    if (!res.ok || !res.body) { setState("error"); return; }

    const reader  = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    const collected: typeof docSections = [];

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const line of lines) {
        if (!line.startsWith("data: ")) continue;
        try {
          const ev = JSON.parse(line.slice(6).trim());
          if (ev.type === "error")   { setState("error"); return; }
          if (ev.type === "meta")    setMeta(ev.data);
          if (ev.type === "section") {
            const sec = { key: ev.key, title: ev.title, content: ev.content };
            collected.push(sec);
            setDocSections([...collected], tool);
          }
          if (ev.type === "done") setState("ready");
        } catch { /* ligne mal formée */ }
      }
    }
  }

  async function exportWord() {
    setState("exporting");
    setExportError(null);
    const data = {
      ...(meta ?? {}),
      ...Object.fromEntries(docSections.map(s => [s.key, s.content])),
    };
    try {
      const res = await fetch(`/backend/api/documents/${slug}/export`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data, doc_type: tool }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({})) as { detail?: string };
        throw new Error(body.detail ?? `Erreur serveur ${res.status}`);
      }
      const blob  = await res.blob();
      const match = (res.headers.get("Content-Disposition") ?? "").match(/filename="([^"]+)"/);
      const fname = match ? match[1] : `${slug}.docx`;
      const url   = URL.createObjectURL(blob);
      const a     = document.createElement("a");
      a.href = url; a.download = fname; a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Erreur inconnue");
    } finally {
      setState("ready");
    }
  }

  function reset() {
    setState("idle");
    setMeta(null);
    setDocSections([], tool);
    hasAutoStarted.current = false;
  }

  return (
    <aside style={{
      position: "relative", display: "flex", flexDirection: "column",
      height: "100vh", width: 560, flexShrink: 0,
      borderLeft: `3px solid ${accentColor}`,
      transition: "border-color 0.2s ease",
    }}>
      {/* ── Header ── */}
      <div style={{
        padding: "10px 14px", borderBottom: "1px solid var(--border)",
        background: "var(--bg-white)",
        display: "flex", alignItems: "center", justifyContent: "space-between",
        flexShrink: 0,
      }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ width: 8, height: 8, borderRadius: "50%", background: accentColor, transition: "background 0.2s" }} />
          <FileText size={13} color={accentColor} />
          <span style={{ fontSize: 13, fontWeight: 600, color: "var(--text-primary)", fontFamily: "var(--font-ui)" }}>
            {config.label}
          </span>
          {(state === "streaming" || state === "loading") && (
            <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: "var(--text-muted)" }}>
              <Loader2 size={11} className="animate-spin" />
              {state === "loading" ? "Chargement…" : "Rédaction…"}
            </span>
          )}
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {/* ── Sélecteur de couleur ── */}
          <div style={{ position: "relative" }}>
            <button
              onClick={(e) => { e.stopPropagation(); setShowPalette(p => !p); }}
              title="Couleur du document"
              style={{
                display: "flex", alignItems: "center", gap: 4,
                padding: "4px 7px", borderRadius: 6,
                border: "1px solid var(--border)", background: "var(--bg-app)",
                cursor: "pointer", color: "var(--text-secondary)",
              }}
            >
              <Palette size={12} />
              <div style={{
                width: 10, height: 10, borderRadius: "50%",
                background: accentColor, border: "1.5px solid rgba(0,0,0,0.1)",
                transition: "background 0.2s",
              }} />
            </button>

            {showPalette && (
              <div
                onClick={(e) => e.stopPropagation()}
                style={{
                  position: "absolute", top: "calc(100% + 6px)", right: 0,
                  background: "var(--bg-white)", border: "1px solid var(--border)",
                  borderRadius: 10, padding: 10, zIndex: 100,
                  boxShadow: "0 4px 20px rgba(0,0,0,0.12)",
                  display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 6,
                  width: 140,
                }}
              >
                {COLOR_PALETTE.map(({ hex, label }) => (
                  <button
                    key={hex}
                    onClick={() => handleColorChange(hex)}
                    title={label}
                    style={{
                      width: 24, height: 24, borderRadius: "50%",
                      background: hex, border: "none", cursor: "pointer",
                      outline: accentColor === hex ? `2px solid ${hex}` : "none",
                      outlineOffset: 2,
                      transform: accentColor === hex ? "scale(1.15)" : "scale(1)",
                      transition: "transform 0.12s, outline 0.12s",
                    }}
                    onMouseEnter={(e) => { e.currentTarget.style.transform = "scale(1.2)"; }}
                    onMouseLeave={(e) => { e.currentTarget.style.transform = accentColor === hex ? "scale(1.15)" : "scale(1)"; }}
                  />
                ))}
              </div>
            )}
          </div>

          {state === "idle" && (
            <button onClick={buildDocument} disabled={!conversationId} style={{
              padding: "5px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600,
              background: conversationId ? accentColor : "var(--border)",
              color: conversationId ? "#fff" : "var(--text-muted)",
              border: "none", cursor: conversationId ? "pointer" : "not-allowed",
              fontFamily: "var(--font-ui)", transition: "background 0.2s",
            }}>
              Construire
            </button>
          )}
          {state === "ready" && (
            <>
              <button onClick={exportWord} style={{
                display: "flex", alignItems: "center", gap: 5,
                padding: "5px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600,
                background: accentColor, color: "#fff", border: "none", cursor: "pointer",
                fontFamily: "var(--font-ui)", transition: "background 0.2s",
              }}>
                <Download size={12} /> Exporter Word
              </button>
              <button onClick={reset} title="Réinitialiser" style={{ background: "none", border: "none", cursor: "pointer", padding: 2 }}>
                <RefreshCw size={13} color="var(--text-muted)" />
              </button>
            </>
          )}
          {state === "error" && (
            <button onClick={reset} style={{
              padding: "5px 12px", borderRadius: 6, fontSize: 12,
              background: "#fee2e2", color: "#b91c1c", border: "none", cursor: "pointer",
            }}>
              Réessayer
            </button>
          )}
          <button onClick={onClose} title="Fermer" style={{ background: "none", border: "none", cursor: "pointer", padding: 2 }}>
            <X size={14} color="var(--text-muted)" />
          </button>
        </div>
      </div>

      {/* ── Export error banner ── */}
      {exportError && (
        <div style={{
          padding: "6px 14px", background: "#fee2e2", borderBottom: "1px solid #fca5a5",
          fontSize: 12, color: "#b91c1c", fontFamily: "var(--font-ui)",
          display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0,
        }}>
          <span>⚠ Export échoué : {exportError}</span>
          <button onClick={() => setExportError(null)} style={{ background: "none", border: "none", cursor: "pointer", color: "#b91c1c", fontSize: 14, padding: "0 4px" }}>×</button>
        </div>
      )}

      {/* ── Document preview ── */}
      <div style={{ flex: 1, overflowY: "auto" }}>
        <DocPreview
          meta={meta}
          sections={docSections}
          streaming={state === "streaming"}
          docType={tool}
          accentColor={accentColor}
          onUpdateSection={updateSection}
        />
      </div>

      {/* ── Export overlay ── */}
      {state === "exporting" && (
        <div style={{
          position: "absolute", inset: 0, background: "rgba(255,255,255,0.82)",
          display: "flex", alignItems: "center", justifyContent: "center", gap: 10, zIndex: 50,
        }}>
          <Loader2 size={18} className="animate-spin" color={accentColor} />
          <span style={{ fontSize: 13, color: "var(--text-secondary)", fontFamily: "var(--font-ui)" }}>
            Génération du fichier Word…
          </span>
        </div>
      )}
    </aside>
  );
}
