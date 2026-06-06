"use client";
import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { FileText } from "lucide-react";
import SidebarLeft from "@/components/sidebar-left/SidebarLeft";
import SidebarRight from "@/components/sidebar-right/SidebarRight";
import ChatWindow from "./ChatWindow";
import ChatInput from "./ChatInput";
import LLMSelector from "./LLMSelector";
import { useChatStore } from "@/store/chatStore";
import { api } from "@/lib/api";
import { streamChat } from "@/lib/stream";
import { getDocConfig } from "@/lib/docTypes";
import type { DocSection } from "@/store/chatStore";

// ── localStorage helpers pour restaurer docTool après reload ──────────────────

function saveDocTool(conversationId: string, docTool: string) {
  try { localStorage.setItem(`tondiaris:doc:${conversationId}`, docTool); } catch { /* noop */ }
}
function loadDocTool(conversationId: string): string | null {
  try { return localStorage.getItem(`tondiaris:doc:${conversationId}`); } catch { return null; }
}
function clearDocTool(conversationId: string) {
  try { localStorage.removeItem(`tondiaris:doc:${conversationId}`); } catch { /* noop */ }
}

export default function ChatLayout({ conversationId }: { conversationId: string | null }) {
  const router = useRouter();
  const {
    setMessages, addMessage, selectedLlmId, selectedModelId,
    setStreaming, appendStreamChunk, clearStreamingContent,
    updateConversationTitle, addConversation,
    currentArtifact, currentArtifactAction, setCurrentArtifact,
    docSections, docTool, updateDocSection, clearDocSections,
    triggerRebuildDocument,
  } = useChatStore();

  const prevConversationId = useRef<string | null | undefined>(undefined);

  // ── Réinitialiser l'état document à chaque changement de conversation ────────
  useEffect(() => {
    if (prevConversationId.current === conversationId) return;
    prevConversationId.current = conversationId;

    // Réinitialiser panneau et sections
    setCurrentArtifact(null);
    clearDocSections();

    if (!conversationId) { setMessages([]); return; }

    api.conversations.get(conversationId)
      .then((d) => setMessages(d.messages))
      .catch(() => router.push("/chat"));

    // Restaurer docTool depuis localStorage (pour le bouton "Rouvrir")
    const savedTool = loadDocTool(conversationId);
    if (savedTool) {
      // On ne rouvre pas automatiquement, mais on prépare le store pour le chip
      useChatStore.setState({ docTool: savedTool });
    }
  }, [conversationId, setMessages, router, setCurrentArtifact, clearDocSections]);

  async function handleSend(message: string) {
    addMessage({
      id: crypto.randomUUID(), conversation_id: conversationId ?? "",
      role: "user", content: message, model_id: null,
      created_at: new Date().toISOString(),
    });
    setStreaming(true);
    clearStreamingContent();
    let newId = conversationId;

    const priorIds = new Set(useChatStore.getState().messages.map((m) => m.id));

    try {
      for await (const ev of streamChat({
        message,
        conversation_id: conversationId ?? undefined,
        llm_id: selectedLlmId,
        model_id: selectedModelId,
        docSections: docSections as DocSection[],
        docTool,
      })) {
        if (ev.type === "conversation_id" && ev.conversation_id) {
          newId = ev.conversation_id;
          if (!conversationId) {
            router.push(`/chat/${ev.conversation_id}`);
            addConversation({
              id: ev.conversation_id, title: "Nouvelle conversation",
              llm_id: selectedLlmId, model_id: selectedModelId,
              created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
            });
          }
        }
        else if (ev.type === "chunk" && ev.chunk)
          appendStreamChunk(ev.chunk);
        else if (ev.type === "title" && ev.title && newId)
          updateConversationTitle(newId, ev.title);
        else if (ev.type === "artifact" && ev.artifact) {
          const action = ev.artifactAction === "generate" ? "generate" : "open";
          // Sauvegarder docTool pour restauration après reload
          if (newId) saveDocTool(newId, ev.artifact);
          if (action === "generate" && currentArtifact === ev.artifact) {
            triggerRebuildDocument();
          } else {
            setCurrentArtifact(ev.artifact, action);
          }
        }

        // ── Section events ──
        else if (ev.type === "section_update" && ev.sectionKey && ev.sectionContent !== undefined) {
          updateDocSection(ev.sectionKey, ev.sectionContent);
          // Persister en DB immédiatement
          const state = useChatStore.getState();
          const tool  = state.docTool;
          const cid   = newId ?? conversationId;
          if (tool && cid) {
            const sec = state.docSections.find(s => s.key === ev.sectionKey);
            const idx = state.docSections.findIndex(s => s.key === ev.sectionKey);
            if (sec) {
              api.documents.updateSection(tool, ev.sectionKey, {
                conversation_id: cid,
                title: sec.title,
                content: ev.sectionContent,
                position: idx,
              }).catch(() => {});
            }
          }
        }
        else if (ev.type === "section_proposal" && ev.sectionKey && ev.sectionContent !== undefined) {
          addMessage({
            id:              crypto.randomUUID(),
            conversation_id: newId ?? "",
            role:            "assistant",
            content:         "",
            model_id:        selectedModelId,
            created_at:      new Date().toISOString(),
            metadata: {
              type:    "section_proposal",
              key:     ev.sectionKey,
              content: ev.sectionContent,
              title:   docSections.find(s => s.key === ev.sectionKey)?.title ?? ev.sectionKey,
            },
          });
        }
        else if (ev.type === "section_question" && ev.sectionKeys && ev.sectionQuestion) {
          addMessage({
            id:              crypto.randomUUID(),
            conversation_id: newId ?? "",
            role:            "assistant",
            content:         "",
            model_id:        selectedModelId,
            created_at:      new Date().toISOString(),
            metadata: {
              type:     "section_question",
              keys:     ev.sectionKeys,
              question: ev.sectionQuestion,
              sections: docSections.filter(s => ev.sectionKeys!.includes(s.key)),
            },
          });
        }
        else if (ev.type === "error") {
          addMessage({
            id:              crypto.randomUUID(),
            conversation_id: newId ?? "",
            role:            "assistant",
            content:         ev.error ?? "Une erreur est survenue",
            model_id:        selectedModelId,
            created_at:      new Date().toISOString(),
          });
          break;
        }
        else if (ev.type === "done") break;
      }
    } finally {
      if (newId) {
        api.conversations.get(newId).then((d) => {
          const ephemeral = useChatStore.getState().messages.filter(
            (m) => m.metadata && !priorIds.has(m.id)
          );
          setMessages([...d.messages, ...ephemeral]);
        }).catch(() => {});
      }
      setStreaming(false);
      clearStreamingContent();
    }
  }

  async function handleUpload(file: File) {
    if (!conversationId) return;
    const formData = new FormData();
    formData.append("file", file);
    formData.append("conversation_id", conversationId);
    formData.append("llm_id", selectedLlmId);
    formData.append("model_id", selectedModelId);

    const res = await fetch("/backend/api/upload", { method: "POST", body: formData });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: "Erreur inconnue" }));
      throw new Error(err.detail ?? "Erreur lors de l'upload");
    }
    api.conversations.get(conversationId).then((d) => setMessages(d.messages)).catch(() => {});
  }

  // Chip "Rouvrir le document" — visible quand panneau fermé mais document connu
  const showReopenChip = !currentArtifact && docTool && conversationId;
  const reopenConfig   = showReopenChip ? getDocConfig(docTool) : null;

  return (
    <div style={{ display: "flex", height: "100vh", background: "var(--bg-app)" }}>
      <SidebarLeft />

      <main style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0, overflow: "hidden" }}>
        <div style={{
          padding: "10px 20px", borderBottom: "1px solid var(--border)",
          background: "var(--bg-white)", display: "flex", alignItems: "center", gap: 12, flexShrink: 0,
        }}>
          <LLMSelector />

          {/* Chip rouvrir document */}
          {showReopenChip && reopenConfig && (
            <button
              onClick={() => setCurrentArtifact(docTool, "open")}
              style={{
                display: "flex", alignItems: "center", gap: 6,
                padding: "4px 10px", borderRadius: 20,
                border: `1.5px solid ${reopenConfig.color}`,
                background: "transparent",
                color: reopenConfig.color,
                fontSize: 12, fontWeight: 500,
                cursor: "pointer",
                transition: "background 0.15s",
                fontFamily: "var(--font-ui)",
                marginLeft: "auto",
              }}
              onMouseEnter={(e) => { e.currentTarget.style.background = `${reopenConfig.color}18`; }}
              onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}
            >
              <FileText size={12} />
              {reopenConfig.label}
            </button>
          )}
        </div>

        <ChatWindow onSend={handleSend} />

        <ChatInput onSend={handleSend} onUpload={handleUpload} conversationId={conversationId} />
      </main>

      {currentArtifact && (
        <SidebarRight
          conversationId={conversationId}
          tool={currentArtifact}
          autoGenerate={currentArtifactAction === "generate"}
          onClose={() => setCurrentArtifact(null)}
        />
      )}
    </div>
  );
}
