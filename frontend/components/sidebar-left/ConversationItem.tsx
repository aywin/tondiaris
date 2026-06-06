"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { useChatStore } from "@/store/chatStore";
import { formatDate } from "@/lib/utils";
import type { Conversation } from "@/types";

export default function ConversationItem({
  conversation,
  isActive,
}: {
  conversation: Conversation;
  isActive: boolean;
}) {
  const router = useRouter();
  const { removeConversation } = useChatStore();
  const [hovered, setHovered] = useState(false);

  async function handleDelete(e: React.MouseEvent) {
    e.stopPropagation();
    await api.conversations.delete(conversation.id);
    removeConversation(conversation.id);
    if (isActive) router.push("/chat");
  }

  return (
    <div
      onClick={() => router.push(`/chat/${conversation.id}`)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        display: "flex", alignItems: "center", justifyContent: "space-between",
        gap: "8px", padding: "9px 10px", borderRadius: "8px", cursor: "pointer",
        background: isActive ? "var(--brand-light)" : hovered ? "var(--bg-app)" : "transparent",
        marginBottom: "2px", transition: "background 0.1s",
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{
          color: isActive ? "var(--brand)" : "var(--text-primary)",
          fontSize: "13px", fontWeight: isActive ? "500" : "400",
          overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap",
          lineHeight: "1.4", fontFamily: "var(--font-ui)",
        }}>
          {conversation.title}
        </p>
        <p style={{ color: "var(--text-muted)", fontSize: "11px", marginTop: "2px", fontFamily: "var(--font-ui)" }}>
          {formatDate(conversation.updated_at)}
        </p>
      </div>
      {(hovered || isActive) && (
        <button
          onClick={handleDelete}
          style={{ padding: "3px", borderRadius: "4px", color: "var(--border-strong)", border: "none", background: "none", cursor: "pointer" }}
          onMouseEnter={(e) => (e.currentTarget.style.color = "#ef4444")}
          onMouseLeave={(e) => (e.currentTarget.style.color = "var(--border-strong)")}
        >
          <Trash2 size={12} />
        </button>
      )}
    </div>
  );
}
