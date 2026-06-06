"use client";
import { useEffect, useRef } from "react";
import { useChatStore } from "@/store/chatStore";
import MessageBubble from "./MessageBubble";

/** Supprime les tags [SECTION...] du texte affiché pendant le streaming. */
function stripSectionTags(text: string): string {
  // Tags complets — closing tag avec ou sans clé : [/SECTION_PROPOSAL] ou [/SECTION_PROPOSAL:key]
  let clean = text.replace(
    /\[SECTION(?:_PROPOSAL|_QUESTION)?:[^\]]*\][\s\S]*?\[\/SECTION(?:_PROPOSAL|_QUESTION)?(?::[^\]]+)?\]/g,
    ""
  );
  // Tag ouvert en cours de streaming (pas encore fermé)
  clean = clean.replace(/\[SECTION(?:_PROPOSAL|_QUESTION)?:[^\]]*\][\s\S]*$/, "");
  return clean.replace(/\n{3,}/g, "\n\n").trim();
}

const SUGGESTIONS = [
  { icon: "📄", label: "Commence mon rapport de stage",  subtitle: "Stage en entreprise" },
  { icon: "🎓", label: "Rédige mon rapport PFE",         subtitle: "Projet de fin d'études" },
  { icon: "📚", label: "Aide-moi avec mon mémoire",      subtitle: "Licence ou Master" },
  { icon: "🎤", label: "Prépare ma soutenance",          subtitle: "Plan de présentation" },
];

export default function ChatWindow({ onSend }: { onSend?: (msg: string) => void }) {
  const { messages, isStreaming, streamingContent } = useChatStore();
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, streamingContent]);

  /* ── Écran de bienvenue ── */
  if (messages.length === 0 && !isStreaming) {
    return (
      <div style={{
        flex: 1,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--bg-chat)",
        padding: "32px 24px",
      }}>
        {/* Logo mark */}
        <div style={{
          width: 52,
          height: 52,
          borderRadius: 16,
          background: "linear-gradient(135deg, var(--brand) 0%, var(--brand-hover) 100%)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          marginBottom: 20,
          boxShadow: "0 8px 24px rgba(22,101,52,0.22)",
        }}>
          <span style={{ color: "#fff", fontWeight: 700, fontSize: 22, fontFamily: "var(--font-ui)" }}>T</span>
        </div>

        <h1 style={{
          color: "var(--text-primary)",
          fontSize: 20,
          fontWeight: 600,
          marginBottom: 6,
          textAlign: "center",
          fontFamily: "var(--font-ui)",
          letterSpacing: "-0.3px",
        }}>
          Bonjour — rédigeons ensemble.
        </h1>
        <p style={{
          color: "var(--text-secondary)",
          fontSize: 14,
          marginBottom: 32,
          textAlign: "center",
          maxWidth: 360,
          lineHeight: 1.6,
          fontFamily: "var(--font-ui)",
        }}>
          Rapport de stage, PFE, mémoire, soutenance — dis-moi où tu en es.
        </p>

        {/* Suggestion cards */}
        <div style={{
          display: "grid",
          gridTemplateColumns: "1fr 1fr",
          gap: 10,
          width: "100%",
          maxWidth: 460,
        }}>
          {SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              style={{
                display: "flex",
                alignItems: "flex-start",
                gap: 12,
                padding: "14px 16px",
                borderRadius: 12,
                background: "var(--bg-white)",
                border: "1.5px solid var(--border)",
                cursor: "pointer",
                textAlign: "left",
                transition: "border-color 0.15s, box-shadow 0.15s",
              }}
              onClick={() => onSend?.(s.label)}
              onMouseEnter={(e) => {
                e.currentTarget.style.borderColor = "var(--brand)";
                e.currentTarget.style.boxShadow = "0 2px 12px rgba(22,101,52,0.1)";
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.borderColor = "var(--border)";
                e.currentTarget.style.boxShadow = "none";
              }}
            >
              <span style={{ fontSize: 20, flexShrink: 0, lineHeight: 1.2 }}>{s.icon}</span>
              <div>
                <div style={{ color: "var(--text-primary)", fontSize: 13, fontWeight: 500, lineHeight: 1.3 }}>
                  {s.label}
                </div>
                <div style={{ color: "var(--text-muted)", fontSize: 11, marginTop: 3 }}>
                  {s.subtitle}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  /* ── Zone messages ── */
  return (
    <div style={{ flex: 1, overflowY: "auto", background: "var(--bg-chat)" }}>
      <div style={{
        minHeight: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        maxWidth: 760,
        margin: "0 auto",
        padding: "24px 20px",
      }}>
        {messages.map((msg) => (
          <MessageBubble key={msg.id} role={msg.role} content={msg.content} metadata={msg.metadata} onSendMessage={onSend} />
        ))}

        {isStreaming && streamingContent && (
          <MessageBubble role="assistant" content={stripSectionTags(streamingContent)} isStreaming />
        )}

        {isStreaming && !streamingContent && (
          <div className="fade-up" style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 20 }}>
            <div style={{
              width: 32, height: 32, borderRadius: "50%",
              background: "linear-gradient(135deg, var(--brand), var(--brand-hover))",
              display: "flex", alignItems: "center", justifyContent: "center",
              flexShrink: 0, boxShadow: "0 2px 8px rgba(22,101,52,0.2)",
            }}>
              <span style={{ color: "#fff", fontWeight: 700, fontSize: 12 }}>T</span>
            </div>
            <div style={{ display: "flex", gap: 5, alignItems: "center" }}>
              {[0, 1, 2].map((i) => (
                <div key={i} style={{
                  width: 7, height: 7, borderRadius: "50%",
                  background: "var(--brand)", opacity: 0.5,
                  animation: "bounce 1.2s infinite",
                  animationDelay: `${i * 0.2}s`,
                }} />
              ))}
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
