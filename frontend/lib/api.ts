import { API_URL } from "./constants";
import type { Conversation, ConversationWithMessages, LLMProvider } from "@/types";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error((err as { error: string }).error ?? "Erreur serveur");
  }
  return res.json();
}

export interface SavedDocumentState {
  exists: boolean;
  meta?: Record<string, string>;
  sections?: Array<{ key: string; title: string; content: string }>;
}

export const api = {
  llms: {
    list: (): Promise<LLMProvider[]> => request("/api/llms"),
  },
  conversations: {
    list: (): Promise<Conversation[]> => request("/api/chat/conversations"),
    get: (id: string): Promise<ConversationWithMessages> =>
      request(`/api/chat/conversations/${id}`),
    delete: (id: string): Promise<void> =>
      request(`/api/chat/conversations/${id}`, { method: "DELETE" }),
  },
  documents: {
    getState: (docType: string, conversationId: string): Promise<SavedDocumentState> =>
      request(`/api/documents/${docType.replace(/_/g, "-")}/state?conversation_id=${conversationId}`),

    updateSection: (
      docType: string,
      sectionKey: string,
      body: { conversation_id: string; title: string; content: string; position: number }
    ): Promise<{ ok: boolean }> =>
      request(`/api/documents/${docType.replace(/_/g, "-")}/sections/${sectionKey}`, {
        method: "PATCH",
        body: JSON.stringify(body),
      }),
  },
};
