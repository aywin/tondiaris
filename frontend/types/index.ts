export interface SectionProposalMeta {
  type: "section_proposal";
  key: string;
  title: string;
  content: string;
}

export interface SectionQuestionMeta {
  type: "section_question";
  keys: string[];
  question: string;
  sections: { key: string; title: string; content: string }[];
}

export type MessageMetadata = SectionProposalMeta | SectionQuestionMeta;

export interface Message {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  model_id: string | null;
  created_at: string;
  metadata?: MessageMetadata;
}

export interface Conversation {
  id: string;
  title: string;
  llm_id: string;
  model_id: string;
  created_at: string;
  updated_at: string;
}

export interface ConversationWithMessages extends Conversation {
  messages: Message[];
}

export interface ModelInfo {
  id: string;
  name: string;
  tier: "fast" | "advanced";
  context_tokens: number;
  description: string;
}

export interface LLMProvider {
  id: string;
  name: string;
  description: string;
  active: boolean;
  models: ModelInfo[];
}
