"use client";
import { useEffect } from "react";
import { useRouter, usePathname } from "next/navigation";
import { Plus, MessageSquare } from "lucide-react";
import { useChatStore } from "@/store/chatStore";
import { api } from "@/lib/api";
import ConversationItem from "./ConversationItem";

export default function SidebarLeft() {
  const router   = useRouter();
  const pathname = usePathname();
  const { conversations, setConversations } = useChatStore();

  useEffect(() => {
    api.conversations.list().then(setConversations).catch(() => {});
  }, [setConversations]);

  const activeId = pathname.startsWith("/chat/")
    ? pathname.replace("/chat/", "")
    : null;

  return (
    <aside style={{
      background: "var(--bg-sidebar)",
      borderRight: "1px solid var(--border)",
      width: 260,
      flexShrink: 0,
      display: "flex",
      flexDirection: "column",
      height: "100%",
    }}>
      {/* Logo + New chat */}
      <div style={{ padding: "18px 14px 14px", borderBottom: "1px solid var(--border)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
          <div style={{
            width: 30, height: 30, borderRadius: 9,
            background: "linear-gradient(135deg, var(--brand), var(--brand-hover))",
            display: "flex", alignItems: "center", justifyContent: "center",
            boxShadow: "0 2px 8px rgba(22,101,52,0.18)",
          }}>
            <span style={{ color: "#fff", fontWeight: 700, fontSize: 13 }}>T</span>
          </div>
          <span style={{
            color: "var(--text-primary)",
            fontWeight: 600,
            fontSize: 15,
            letterSpacing: "-0.3px",
            fontFamily: "var(--font-ui)",
          }}>
            Tondiaris
          </span>
        </div>

        <button
          onClick={() => router.push("/chat")}
          style={{
            width: "100%",
            display: "flex", alignItems: "center", justifyContent: "center",
            gap: 6,
            padding: "8px 16px",
            borderRadius: 9,
            background: "var(--brand)",
            color: "#fff",
            fontSize: 13,
            fontWeight: 500,
            border: "none",
            cursor: "pointer",
            transition: "background 0.15s",
            fontFamily: "var(--font-ui)",
          }}
          onMouseEnter={(e) => (e.currentTarget.style.background = "var(--brand-hover)")}
          onMouseLeave={(e) => (e.currentTarget.style.background = "var(--brand)")}
        >
          <Plus size={14} strokeWidth={2.5} />
          Nouveau chat
        </button>
      </div>

      {/* Conversation list */}
      <div style={{ flex: 1, overflowY: "auto", padding: "6px 8px" }}>
        {conversations.length === 0 ? (
          <div style={{ textAlign: "center", padding: "32px 16px" }}>
            <MessageSquare size={20} style={{ color: "var(--border-strong)", margin: "0 auto 8px" }} />
            <p style={{ color: "var(--text-muted)", fontSize: 13, fontFamily: "var(--font-ui)" }}>
              Aucune conversation
            </p>
          </div>
        ) : (
          conversations.map((conv) => (
            <ConversationItem
              key={conv.id}
              conversation={conv}
              isActive={conv.id === activeId}
            />
          ))
        )}
      </div>
    </aside>
  );
}
