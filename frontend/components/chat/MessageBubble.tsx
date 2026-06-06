"use client";
import { useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { CheckCircle, XCircle, ChevronDown, ChevronUp, Copy, Check } from "lucide-react";
import type { Message, SectionProposalMeta, SectionQuestionMeta } from "@/types";
import { useChatStore } from "@/store/chatStore";

interface Props {
  role: "user" | "assistant";
  content: string;
  isStreaming?: boolean;
  metadata?: Message["metadata"];
  onSendMessage?: (msg: string) => void;
}

// ── Bouton copier générique ───────────────────────────────────────────────────

function CopyButton({ text, small }: { text: string; small?: boolean }) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  return (
    <button
      onClick={handleCopy}
      title="Copier"
      style={{
        display: "flex", alignItems: "center", gap: 4,
        padding: small ? "2px 6px" : "4px 8px",
        borderRadius: 5,
        border: "1px solid rgba(255,255,255,0.15)",
        background: "rgba(255,255,255,0.08)",
        color: copied ? "#4ade80" : "rgba(255,255,255,0.7)",
        cursor: "pointer",
        fontSize: 11,
        fontFamily: "var(--font-ui)",
        transition: "all 0.15s",
      }}
      onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.15)"; }}
      onMouseLeave={(e) => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; }}
    >
      {copied ? <Check size={11} /> : <Copy size={11} />}
      {!small && (copied ? "Copié" : "Copier")}
    </button>
  );
}

// ── Composants markdown personnalisés ─────────────────────────────────────────

const mdComponents = {
  // Paragraphe
  p: ({ children }: { children?: React.ReactNode }) => (
    <p style={{ margin: "0 0 10px 0", lineHeight: 1.65 }}>{children}</p>
  ),

  // Listes
  ul: ({ children }: { children?: React.ReactNode }) => (
    <ul style={{ margin: "0 0 10px 0", paddingLeft: 20, lineHeight: 1.65 }}>{children}</ul>
  ),
  ol: ({ children }: { children?: React.ReactNode }) => (
    <ol style={{ margin: "0 0 10px 0", paddingLeft: 20, lineHeight: 1.65 }}>{children}</ol>
  ),
  li: ({ children }: { children?: React.ReactNode }) => (
    <li style={{ marginBottom: 3 }}>{children}</li>
  ),

  // Titres (réduits pour le chat)
  h1: ({ children }: { children?: React.ReactNode }) => (
    <h1 style={{ fontSize: 15, fontWeight: 700, margin: "14px 0 6px", color: "var(--text-primary)" }}>{children}</h1>
  ),
  h2: ({ children }: { children?: React.ReactNode }) => (
    <h2 style={{ fontSize: 14, fontWeight: 700, margin: "12px 0 5px", color: "var(--text-primary)" }}>{children}</h2>
  ),
  h3: ({ children }: { children?: React.ReactNode }) => (
    <h3 style={{ fontSize: 13, fontWeight: 600, margin: "10px 0 4px", color: "var(--text-secondary)" }}>{children}</h3>
  ),

  // Texte en gras / italique
  strong: ({ children }: { children?: React.ReactNode }) => (
    <strong style={{ fontWeight: 700 }}>{children}</strong>
  ),
  em: ({ children }: { children?: React.ReactNode }) => (
    <em style={{ fontStyle: "italic" }}>{children}</em>
  ),

  // Blockquote
  blockquote: ({ children }: { children?: React.ReactNode }) => (
    <blockquote style={{
      borderLeft: "3px solid var(--border-strong)",
      background: "var(--bg-app)",
      margin: "8px 0",
      padding: "6px 12px",
      color: "var(--text-secondary)",
      fontStyle: "italic",
      borderRadius: "0 4px 4px 0",
    }}>
      {children}
    </blockquote>
  ),

  // Lien
  a: ({ href, children }: { href?: string; children?: React.ReactNode }) => (
    <a href={href} target="_blank" rel="noopener noreferrer" style={{
      color: "var(--brand)", textDecoration: "underline", textDecorationColor: "transparent",
    }}
      onMouseEnter={(e) => { (e.currentTarget as HTMLAnchorElement).style.textDecorationColor = "var(--brand)"; }}
      onMouseLeave={(e) => { (e.currentTarget as HTMLAnchorElement).style.textDecorationColor = "transparent"; }}
    >
      {children}
    </a>
  ),

  // Code inline
  code: ({ children, className }: { children?: React.ReactNode; className?: string }) => {
    const isBlock = Boolean(className?.startsWith("language-"));
    if (isBlock) return <code className={className}>{children}</code>;
    return (
      <code style={{
        background: "rgba(0,0,0,0.07)",
        border: "1px solid rgba(0,0,0,0.08)",
        borderRadius: 4,
        padding: "1px 5px",
        fontSize: "0.87em",
        fontFamily: "ui-monospace, 'Cascadia Code', monospace",
        color: "#b45309",
      }}>
        {children}
      </code>
    );
  },

  // Bloc de code (pre > code)
  pre: ({ children }: { children?: React.ReactNode }) => {
    // Extraire le contenu et le langage
    let codeText = "";
    let lang = "";
    try {
      const codeEl = (children as React.ReactElement);
      const props = codeEl?.props as { children?: string; className?: string };
      codeText = props?.children ?? "";
      lang = (props?.className ?? "").replace("language-", "");
    } catch { /* noop */ }

    return (
      <div style={{
        position: "relative",
        margin: "10px 0",
        borderRadius: 8,
        overflow: "hidden",
        border: "1px solid rgba(255,255,255,0.06)",
      }}>
        {/* Header barre */}
        <div style={{
          display: "flex", alignItems: "center", justifyContent: "space-between",
          padding: "5px 12px",
          background: "#161b22",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
        }}>
          <span style={{
            fontSize: 10, color: "rgba(255,255,255,0.45)",
            fontFamily: "var(--font-ui)", textTransform: "uppercase", letterSpacing: 0.5,
          }}>
            {lang || "code"}
          </span>
          <CopyButton text={codeText} small />
        </div>

        {/* Code body */}
        <pre style={{
          margin: 0,
          padding: "14px 16px",
          background: "#0d1117",
          overflowX: "auto",
          fontSize: 12.5,
          lineHeight: 1.6,
          fontFamily: "ui-monospace, 'Cascadia Code', 'Fira Code', monospace",
          color: "#e6edf3",
        }}>
          {children}
        </pre>
      </div>
    );
  },

  // Table
  table: ({ children }: { children?: React.ReactNode }) => (
    <div style={{ overflowX: "auto", margin: "8px 0 12px" }}>
      <table style={{
        borderCollapse: "collapse", width: "100%",
        fontSize: 13, fontFamily: "var(--font-ui)",
      }}>
        {children}
      </table>
    </div>
  ),
  thead: ({ children }: { children?: React.ReactNode }) => (
    <thead style={{ background: "var(--bg-app)" }}>{children}</thead>
  ),
  th: ({ children }: { children?: React.ReactNode }) => (
    <th style={{
      border: "1px solid var(--border)", padding: "6px 10px",
      fontWeight: 600, textAlign: "left", color: "var(--text-primary)",
    }}>
      {children}
    </th>
  ),
  td: ({ children }: { children?: React.ReactNode }) => (
    <td style={{
      border: "1px solid var(--border)", padding: "5px 10px",
      color: "var(--text-secondary)",
    }}>
      {children}
    </td>
  ),

  // Séparateur horizontal
  hr: () => (
    <hr style={{ border: "none", borderTop: "1px solid var(--border)", margin: "12px 0" }} />
  ),
};

// ── Carte de proposition de section ──────────────────────────────────────────

function ProposalCard({ meta }: { meta: SectionProposalMeta }) {
  const { updateDocSection, docSections } = useChatStore();
  const [applied, setApplied] = useState(false);
  const [ignored, setIgnored] = useState(false);
  const [expanded, setExpanded] = useState(false);

  if (applied) return (
    <div style={{ padding: "8px 12px", borderRadius: 8, background: "var(--brand-light)", border: "1px solid var(--brand)", fontSize: 12, color: "var(--brand)", fontFamily: "var(--font-ui)" }}>
      ✓ Section <strong>{meta.title}</strong> mise à jour dans le document.
    </div>
  );
  if (ignored) return (
    <div style={{ padding: "6px 10px", borderRadius: 8, background: "var(--bg-app)", border: "1px solid var(--border)", fontSize: 11, color: "var(--text-muted)", fontFamily: "var(--font-ui)" }}>
      Proposition ignorée.
    </div>
  );

  const existing = docSections.find(s => s.key === meta.key)?.content;
  const preview  = meta.content.slice(0, 200) + (meta.content.length > 200 ? "…" : "");

  return (
    <div style={{
      border: "1px solid var(--border)", borderLeft: "3px solid var(--accent)",
      borderRadius: 8, background: "var(--bg-white)", overflow: "hidden",
      fontFamily: "var(--font-ui)", maxWidth: 480,
    }}>
      <div style={{ padding: "8px 12px", background: "var(--accent-light)", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: "var(--accent)" }}>
          ✏️ Proposition — {meta.title}
        </span>
        <button onClick={() => setExpanded(e => !e)} style={{ background: "none", border: "none", cursor: "pointer", color: "var(--accent)", padding: 0 }}>
          {expanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>
      <div style={{ padding: "8px 12px", fontSize: 11, color: "var(--text-secondary)", lineHeight: 1.6 }}>
        {expanded ? meta.content : preview}
      </div>
      {existing && existing !== "À compléter" && (
        <div style={{ padding: "4px 12px 8px", fontSize: 10, color: "var(--text-muted)", fontStyle: "italic" }}>
          Section actuelle : {existing.slice(0, 80)}…
        </div>
      )}
      <div style={{ padding: "8px 12px", borderTop: "1px solid var(--border)", display: "flex", gap: 8 }}>
        <button
          onClick={() => { updateDocSection(meta.key, meta.content); setApplied(true); }}
          style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: 6, fontSize: 12, fontWeight: 600, background: "var(--brand)", color: "#fff", border: "none", cursor: "pointer" }}
        >
          <CheckCircle size={12} /> Appliquer
        </button>
        <button
          onClick={() => setIgnored(true)}
          style={{ display: "flex", alignItems: "center", gap: 5, padding: "5px 12px", borderRadius: 6, fontSize: 12, background: "var(--bg-app)", color: "var(--text-secondary)", border: "1px solid var(--border)", cursor: "pointer" }}
        >
          <XCircle size={12} /> Ignorer
        </button>
      </div>
    </div>
  );
}

// ── Carte de question de section ──────────────────────────────────────────────

function QuestionCard({ meta, onSendMessage }: { meta: SectionQuestionMeta; onChoose: (key: string) => void; onSendMessage?: (msg: string) => void }) {
  const [chosen, setChosen] = useState<string | null>(null);

  if (chosen) return (
    <div style={{ padding: "8px 12px", borderRadius: 8, background: "var(--brand-light)", border: "1px solid var(--brand)", fontSize: 12, color: "var(--brand)", fontFamily: "var(--font-ui)" }}>
      ✓ Je vais insérer dans <strong>{meta.sections.find(s => s.key === chosen)?.title ?? chosen}</strong>.
    </div>
  );

  return (
    <div style={{
      border: "1px solid var(--border)", borderLeft: "3px solid var(--brand)",
      borderRadius: 8, background: "var(--bg-white)", padding: "10px 12px",
      fontFamily: "var(--font-ui)", maxWidth: 480,
    }}>
      <p style={{ fontSize: 12, color: "var(--text-primary)", marginBottom: 10, lineHeight: 1.5 }}>
        ❓ {meta.question}
      </p>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {meta.sections.map(s => (
          <button
            key={s.key}
            onClick={() => { setChosen(s.key); onSendMessage?.(`Injecte dans la section : ${s.title}`); }}
            style={{
              padding: "5px 10px", borderRadius: 6, fontSize: 11, fontWeight: 500,
              background: "var(--brand-light)", color: "var(--brand)",
              border: "1px solid var(--brand)", cursor: "pointer",
            }}
          >
            {s.title}
          </button>
        ))}
      </div>
    </div>
  );
}

// ── Composant principal ───────────────────────────────────────────────────────

export default function MessageBubble({ role, content, isStreaming, metadata, onSendMessage }: Props) {
  const isUser = role === "user";
  const [showCopy, setShowCopy] = useState(false);

  // Messages structurés (proposal / question)
  if (!isUser && metadata) {
    return (
      <div className="fade-up" style={{ display: "flex", gap: 10, marginBottom: 14, alignItems: "flex-start" }}>
        <div style={{
          width: 30, height: 30, borderRadius: "50%", flexShrink: 0, marginTop: 2,
          background: "linear-gradient(135deg, var(--brand), var(--brand-hover))",
          display: "flex", alignItems: "center", justifyContent: "center",
          color: "#fff", fontWeight: 700, fontSize: 12,
          boxShadow: "0 2px 8px rgba(22,101,52,0.18)",
        }}>T</div>

        {metadata.type === "section_proposal" && (
          <ProposalCard meta={metadata as SectionProposalMeta} />
        )}
        {metadata.type === "section_question" && (
          <QuestionCard
            meta={metadata as SectionQuestionMeta}
            onChoose={() => {}}
            onSendMessage={onSendMessage}
          />
        )}
      </div>
    );
  }

  // Message normal
  return (
    <div className="fade-up" style={{
      display: "flex", width: "100%", marginBottom: 16,
      flexDirection: isUser ? "row-reverse" : "row",
      alignItems: "flex-start", gap: 10,
    }}>
      {/* Avatar */}
      <div style={{
        width: 30, height: 30, borderRadius: "50%", flexShrink: 0, marginTop: 2,
        display: "flex", alignItems: "center", justifyContent: "center",
        fontFamily: "var(--font-ui)",
        ...(isUser
          ? { background: "var(--border)", color: "var(--text-secondary)", fontWeight: 600, fontSize: 12 }
          : { background: "linear-gradient(135deg, var(--brand), var(--brand-hover))", color: "#fff", fontWeight: 700, fontSize: 12, boxShadow: "0 2px 8px rgba(22,101,52,0.18)" }),
      }}>
        {isUser ? "U" : "T"}
      </div>

      {/* Bulle */}
      <div
        style={{ position: "relative", maxWidth: "72%" }}
        onMouseEnter={() => !isUser && setShowCopy(true)}
        onMouseLeave={() => setShowCopy(false)}
      >
        <div style={{
          padding: "11px 15px", borderRadius: 16,
          fontSize: 14, lineHeight: 1.65, fontFamily: "var(--font-ui)",
          ...(isUser
            ? { background: "var(--brand)", color: "#fff", borderTopRightRadius: 4, boxShadow: "0 1px 4px rgba(22,101,52,0.18)" }
            : { background: "var(--bg-white)", color: "var(--text-primary)", border: "1px solid var(--border)", borderTopLeftRadius: 4, boxShadow: "0 1px 3px rgba(0,0,0,0.04)" }),
        }}>
          {isUser ? (
            <p style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", margin: 0 }}>{content}</p>
          ) : isStreaming ? (
            <p style={{ whiteSpace: "pre-wrap", wordBreak: "break-word", margin: 0 }} className="cursor">{content}</p>
          ) : (
            <div style={{ wordBreak: "break-word" }}>
              <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents as never}>
                {content}
              </ReactMarkdown>
            </div>
          )}
        </div>

        {/* Bouton copier — assistant uniquement, visible au hover */}
        {!isUser && !isStreaming && showCopy && content && (
          <div style={{
            position: "absolute", top: -28, right: 0,
            animation: "fadeUp 0.12s ease",
          }}>
            <div style={{
              background: "#1e1e2e",
              borderRadius: 6,
              padding: "2px 4px",
              boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
            }}>
              <CopyButton text={content} small />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
