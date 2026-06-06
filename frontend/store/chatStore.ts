"use client";
import { create } from "zustand";
import type { Conversation, Message, LLMProvider } from "@/types";
import { DEFAULT_LLM_ID, DEFAULT_MODEL_ID } from "@/lib/constants";

export interface DocSection {
  key: string;
  title: string;
  content: string;
}

interface ChatStore {
  conversations: Conversation[];
  messages: Message[];
  selectedLlmId: string;
  selectedModelId: string;
  providers: LLMProvider[];
  isStreaming: boolean;
  streamingContent: string;
  sidebarOpen: boolean;
  currentArtifact: string | null;
  currentArtifactAction: "open" | "generate" | null;

  // Document state — partagé entre SidebarRight et ChatLayout
  docSections: DocSection[];
  docTool: string | null;

  // Signal pour forcer le rebuild du document (incrémenté à chaque demande)
  rebuildDocumentSignal: number;

  setConversations: (convs: Conversation[]) => void;
  addConversation: (conv: Conversation) => void;
  updateConversationTitle: (id: string, title: string) => void;
  removeConversation: (id: string) => void;
  setMessages: (msgs: Message[]) => void;
  addMessage: (msg: Message) => void;
  setSelectedLlm: (llmId: string, modelId: string) => void;
  setProviders: (providers: LLMProvider[]) => void;
  setStreaming: (val: boolean) => void;
  appendStreamChunk: (chunk: string) => void;
  clearStreamingContent: () => void;
  toggleSidebar: () => void;
  setCurrentArtifact: (tool: string | null, action?: "open" | "generate") => void;
  triggerRebuildDocument: () => void;

  // Document actions
  setDocSections: (sections: DocSection[], tool: string) => void;
  updateDocSection: (key: string, content: string) => void;
  clearDocSections: () => void;
}

export const useChatStore = create<ChatStore>((set) => ({
  conversations: [],
  messages: [],
  selectedLlmId: DEFAULT_LLM_ID,
  selectedModelId: DEFAULT_MODEL_ID,
  providers: [],
  isStreaming: false,
  streamingContent: "",
  sidebarOpen: true,
  currentArtifact: null,
  currentArtifactAction: null,
  docSections: [],
  docTool: null,
  rebuildDocumentSignal: 0,

  setConversations: (convs) => set({ conversations: convs }),
  addConversation: (conv) =>
    set((s) => ({ conversations: [conv, ...s.conversations] })),
  updateConversationTitle: (id, title) =>
    set((s) => ({
      conversations: s.conversations.map((c) =>
        c.id === id ? { ...c, title } : c
      ),
    })),
  removeConversation: (id) =>
    set((s) => ({ conversations: s.conversations.filter((c) => c.id !== id) })),
  setMessages: (msgs) => set({ messages: msgs }),
  addMessage: (msg) => set((s) => ({ messages: [...s.messages, msg] })),
  setSelectedLlm: (llmId, modelId) =>
    set({ selectedLlmId: llmId, selectedModelId: modelId }),
  setProviders: (providers) => set({ providers }),
  setStreaming: (val) => set({ isStreaming: val }),
  appendStreamChunk: (chunk) =>
    set((s) => ({ streamingContent: s.streamingContent + chunk })),
  clearStreamingContent: () => set({ streamingContent: "" }),
  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setCurrentArtifact: (tool, action = "open") =>
    set({ currentArtifact: tool, currentArtifactAction: tool ? action : null }),
  triggerRebuildDocument: () =>
    set((s) => ({ rebuildDocumentSignal: s.rebuildDocumentSignal + 1 })),

  setDocSections: (sections, tool) => set({ docSections: sections, docTool: tool }),
  updateDocSection: (key, content) =>
    set((s) => ({
      docSections: s.docSections.map((sec) =>
        sec.key === key ? { ...sec, content } : sec
      ),
    })),
  clearDocSections: () => set({ docSections: [], docTool: null }),
}));
