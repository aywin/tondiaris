import { API_URL } from "./constants";
import type { DocSection } from "@/store/chatStore";

interface DocumentContext {
  tool: string;
  sections: Array<{
    key: string;
    title: string;
    content: string;   // résumé 200 chars
    filled: boolean;
  }>;
}

export interface StreamEvent {
  type:
    | "conversation_id"
    | "chunk"
    | "title"
    | "done"
    | "error"
    | "artifact"
    | "section_update"
    | "section_proposal"
    | "section_question";

  // chat
  conversation_id?: string;
  chunk?: string;
  title?: string;
  error?: string;

  // artifact
  artifact?: string;
  artifactAction?: string;

  // section events
  sectionKey?: string;
  sectionContent?: string;
  sectionKeys?: string[];
  sectionQuestion?: string;
}

function buildDocumentContext(
  sections: DocSection[],
  tool: string | null
): DocumentContext | null {
  if (!tool || sections.length === 0) return null;
  return {
    tool,
    sections: sections.map((s) => ({
      key: s.key,
      title: s.title,
      content: s.content ? s.content.slice(0, 200) : "",
      filled: Boolean(s.content && s.content.trim() && s.content !== "À compléter"),
    })),
  };
}

export async function* streamChat(params: {
  message: string;
  conversation_id?: string;
  llm_id: string;
  model_id: string;
  docSections?: DocSection[];
  docTool?: string | null;
}): AsyncGenerator<StreamEvent> {
  const document_context = buildDocumentContext(
    params.docSections ?? [],
    params.docTool ?? null
  );

  const res = await fetch(`${API_URL}/api/chat/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message:          params.message,
      conversation_id:  params.conversation_id,
      llm_id:           params.llm_id,
      model_id:         params.model_id,
      document_context: document_context ?? undefined,
    }),
  });

  if (!res.ok || !res.body) {
    yield { type: "error", error: "Impossible de joindre le serveur" };
    return;
  }

  const reader  = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let firstChunkReceived = false;
  let receivedDone = false;

  while (true) {
    let readResult: ReadableStreamReadResult<Uint8Array>;
    if (!firstChunkReceived) {
      try {
        readResult = await Promise.race([
          reader.read(),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error("timeout")), 30_000)
          ),
        ]);
      } catch {
        yield { type: "error", error: "Délai dépassé — relance ta question" };
        reader.cancel().catch(() => {});
        return;
      }
    } else {
      readResult = await reader.read();
    }

    const { done, value } = readResult;
    if (done) break;
    firstChunkReceived = true;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";

    for (const line of lines) {
      if (!line.startsWith("data: ")) continue;
      const raw = line.slice(6).trim();
      if (raw === "[DONE]") { receivedDone = true; yield { type: "done" }; return; }

      try {
        const ev = JSON.parse(raw) as Record<string, unknown>;

        if (ev.conversation_id)
          yield { type: "conversation_id", conversation_id: ev.conversation_id as string };
        else if (ev.chunk !== undefined)
          yield { type: "chunk", chunk: ev.chunk as string };
        else if (ev.title)
          yield { type: "title", title: ev.title as string };
        else if (ev.artifact)
          yield { type: "artifact", artifact: ev.artifact as string, artifactAction: ev.action as string };
        else if (ev.type === "error")
          yield { type: "error", error: ev.message as string };
        else if (ev.type === "section_update")
          yield { type: "section_update", sectionKey: ev.key as string, sectionContent: ev.content as string };
        else if (ev.type === "section_proposal")
          yield { type: "section_proposal", sectionKey: ev.key as string, sectionContent: ev.content as string };
        else if (ev.type === "section_question")
          yield { type: "section_question", sectionKeys: ev.keys as string[], sectionQuestion: ev.question as string };
      } catch {
        // ligne mal formée — ignorée
      }
    }
  }

  if (!receivedDone) {
    yield { type: "error", error: "Réponse incomplète" };
  }
}
