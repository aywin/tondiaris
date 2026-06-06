"use client";
import { useState, useRef, KeyboardEvent } from "react";
import { ArrowUp, Paperclip, X, Loader2 } from "lucide-react";
import { useChatStore } from "@/store/chatStore";

interface Props {
  onSend: (msg: string) => void;
  onUpload?: (file: File) => Promise<void>;
  conversationId?: string | null;
}

const ACCEPTED = ".pdf,.docx,.doc,.txt,.md";

export default function ChatInput({ onSend, onUpload, conversationId }: Props) {
  const [value, setValue]           = useState("");
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [uploading, setUploading]   = useState(false);
  const textRef  = useRef<HTMLTextAreaElement>(null);
  const fileRef  = useRef<HTMLInputElement>(null);
  const { isStreaming } = useChatStore();

  function send() {
    const msg = value.trim();
    if (!msg || isStreaming || uploading) return;
    setValue("");
    if (textRef.current) textRef.current.style.height = "auto";
    onSend(msg);
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); }
  }

  function autoResize() {
    const el = textRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!fileRef.current) fileRef.current = null as unknown as HTMLInputElement;
    e.target.value = "";
    if (!file || !onUpload) return;

    if (!conversationId) {
      setPendingFile(file);
      return;
    }

    setUploading(true);
    try {
      await onUpload(file);
    } finally {
      setUploading(false);
      setPendingFile(null);
    }
  }

  async function sendPendingFile() {
    if (!pendingFile || !onUpload || !conversationId) return;
    setUploading(true);
    try {
      await onUpload(pendingFile);
      setPendingFile(null);
    } finally {
      setUploading(false);
    }
  }

  // Auto-upload once conversation is created
  const prevConvRef = useRef<string | null | undefined>(undefined);
  if (pendingFile && conversationId && conversationId !== prevConvRef.current) {
    prevConvRef.current = conversationId;
    sendPendingFile();
  }

  const canSend = value.trim().length > 0;
  const busy    = isStreaming || uploading;

  return (
    <div style={{
      padding: "10px 20px 14px",
      background: "var(--bg-white)",
      borderTop: "1px solid var(--border)",
    }}>
      {/* Pending file chip */}
      {pendingFile && (
        <div style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          background: "var(--accent-light)",
          border: "1px solid var(--accent)",
          borderRadius: 6,
          padding: "3px 8px 3px 6px",
          marginBottom: 8,
          fontSize: 12,
          color: "var(--accent)",
          fontWeight: 500,
        }}>
          <Paperclip size={12} />
          {pendingFile.name}
          <button
            onClick={() => setPendingFile(null)}
            style={{ background: "none", border: "none", cursor: "pointer", padding: 0, color: "var(--accent)", lineHeight: 1 }}
          >
            <X size={11} />
          </button>
        </div>
      )}

      <div style={{
        display: "flex",
        alignItems: "flex-end",
        gap: 8,
        background: "var(--bg-app)",
        borderRadius: 14,
        border: `1.5px solid ${canSend ? "var(--brand)" : "var(--border)"}`,
        padding: "8px 10px 8px 12px",
        transition: "border-color 0.2s",
      }}>
        {/* Upload button */}
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          title={!conversationId ? "Commence une conversation pour joindre un fichier" : "Joindre un fichier (PDF, DOCX, TXT)"}
          style={{
            width: 30, height: 30, flexShrink: 0, borderRadius: 8,
            display: "flex", alignItems: "center", justifyContent: "center",
            border: "none", background: "none",
            cursor: busy ? "not-allowed" : "pointer",
            color: uploading ? "var(--brand)" : "var(--text-muted)",
            transition: "color 0.15s",
          }}
          onMouseEnter={(e) => { if (!busy) e.currentTarget.style.color = "var(--brand)"; }}
          onMouseLeave={(e) => { if (!busy) e.currentTarget.style.color = "var(--text-muted)"; }}
        >
          {uploading
            ? <Loader2 size={15} style={{ animation: "spin 1s linear infinite" }} />
            : <Paperclip size={15} />
          }
        </button>

        <input
          ref={fileRef}
          type="file"
          accept={ACCEPTED}
          style={{ display: "none" }}
          onChange={handleFileChange}
        />

        <textarea
          ref={textRef}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={onKey}
          onInput={autoResize}
          placeholder={uploading ? "Analyse du fichier en cours…" : "Écrivez votre message…"}
          rows={1}
          disabled={busy}
          style={{
            flex: 1, background: "transparent", border: "none", outline: "none",
            fontSize: 14, lineHeight: 1.5, resize: "none",
            color: "var(--text-primary)", maxHeight: 160,
            fontFamily: "var(--font-ui)",
          }}
        />

        <button
          onClick={send}
          disabled={!canSend || busy}
          style={{
            width: 32, height: 32, borderRadius: 10, flexShrink: 0,
            display: "flex", alignItems: "center", justifyContent: "center",
            border: "none",
            cursor: canSend && !busy ? "pointer" : "not-allowed",
            background: canSend && !busy ? "var(--brand)" : "var(--border)",
            color: canSend && !busy ? "#fff" : "var(--text-muted)",
            transition: "background 0.15s",
          }}
          onMouseEnter={(e) => { if (canSend && !busy) e.currentTarget.style.background = "var(--brand-hover)"; }}
          onMouseLeave={(e) => { if (canSend && !busy) e.currentTarget.style.background = "var(--brand)"; }}
        >
          <ArrowUp size={15} strokeWidth={2.5} />
        </button>
      </div>

      <p style={{ textAlign: "center", fontSize: 11, color: "var(--text-muted)", marginTop: 6 }}>
        Entrée pour envoyer · Maj+Entrée pour saut de ligne
      </p>
    </div>
  );
}
