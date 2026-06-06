"use client";
import { useEffect, useState } from "react";
import { ChevronDown } from "lucide-react";
import { useChatStore } from "@/store/chatStore";
import { api } from "@/lib/api";
import type { LLMProvider } from "@/types";

const FALLBACK: LLMProvider[] = [
  {
    id: "gemini", name: "Gemini", description: "Contexte très long et multimodal", active: true,
    models: [
      { id: "gemini-2.5-flash", name: "2.5 Flash", tier: "fast",     context_tokens: 1000000, description: "Rapide, économique" },
      { id: "gemini-2.5-pro",   name: "2.5 Pro",   tier: "advanced", context_tokens: 2000000, description: "Raisonnement avancé" },
    ],
  },
  { id: "claude",   name: "Claude",   description: "Rédaction avancée", active: false, models: [] },
  { id: "openai",   name: "ChatGPT",  description: "Polyvalent",        active: false, models: [] },
  { id: "deepseek", name: "DeepSeek", description: "Économique",        active: false, models: [] },
];

export default function LLMSelector() {
  const { providers, selectedLlmId, selectedModelId, setProviders, setSelectedLlm } = useChatStore();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    api.llms.list().then(setProviders).catch(() => setProviders(FALLBACK));
  }, [setProviders]);

  const list   = providers.length > 0 ? providers : FALLBACK;
  const active = list.find((p) => p.id === selectedLlmId) ?? list[0];
  const model  = active?.models.find((m) => m.id === selectedModelId) ?? active?.models[0];

  return (
    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
      {list.map((p) => (
        <div key={p.id} style={{ position: "relative" }}>
          <button
            disabled={!p.active}
            onClick={() => {
              if (!p.active) return;
              setSelectedLlm(p.id, p.models[0]?.id ?? "");
              setOpen((o) => p.id === selectedLlmId ? !o : true);
            }}
            style={{
              display: "flex", alignItems: "center", gap: "5px",
              padding: "5px 12px", borderRadius: "20px", fontSize: "12px",
              fontWeight: "500", cursor: p.active ? "pointer" : "not-allowed",
              border: "1.5px solid",
              transition: "all 0.15s",
              ...(p.id === selectedLlmId && p.active
                ? { background: "#f0faf5", borderColor: "#10b981", color: "#065f46" }
                : p.active
                ? { background: "transparent", borderColor: "#e5e7eb", color: "#6b7280" }
                : { background: "transparent", borderColor: "#f3f4f6", color: "#d1d5db" }),
            }}
          >
            {p.name}
            {!p.active && (
              <span style={{ fontSize: "9px", color: "#d1d5db" }}>bientôt</span>
            )}
            {p.id === selectedLlmId && p.active && model && (
              <ChevronDown size={11} />
            )}
          </button>

          {/* Dropdown */}
          {open && p.id === selectedLlmId && p.active && p.models.length > 1 && (
            <>
              <div style={{ position: "fixed", inset: 0, zIndex: 10 }} onClick={() => setOpen(false)} />
              <div style={{
                position: "absolute", top: "calc(100% + 6px)", left: 0,
                background: "#ffffff", border: "1px solid #e8ecf4",
                borderRadius: "12px", boxShadow: "0 8px 32px rgba(0,0,0,0.1)",
                zIndex: 20, minWidth: "200px", overflow: "hidden",
              }}>
                {p.models.map((m) => (
                  <button key={m.id}
                    onClick={() => { setSelectedLlm(p.id, m.id); setOpen(false); }}
                    style={{
                      width: "100%", textAlign: "left", padding: "10px 16px",
                      background: m.id === selectedModelId ? "#f0faf5" : "transparent",
                      border: "none", cursor: "pointer", transition: "background 0.1s",
                    }}
                    onMouseEnter={(e) => { if (m.id !== selectedModelId) e.currentTarget.style.background = "#f7f8fc"; }}
                    onMouseLeave={(e) => { if (m.id !== selectedModelId) e.currentTarget.style.background = "transparent"; }}
                  >
                    <div style={{ fontSize: "13px", fontWeight: "500", color: m.id === selectedModelId ? "#065f46" : "#374151" }}>
                      {m.name}
                    </div>
                    <div style={{ fontSize: "11px", color: "#9ca3af", marginTop: "2px" }}>
                      {m.description}
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      ))}

      {model && (
        <span style={{ fontSize: "12px", color: "#9ca3af", marginLeft: "4px" }}>· {model.name}</span>
      )}
    </div>
  );
}
