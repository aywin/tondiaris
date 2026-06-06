import DocSection from "./DocSection";
import { getDocConfig } from "@/lib/docTypes";

interface Section { key: string; title: string; content: string; }

interface Props {
  meta: Record<string, string> | null;
  sections: Section[];
  streaming: boolean;
  docType: string;
  accentColor?: string;
  onUpdateSection: (key: string, content: string) => void;
}

export default function DocPreview({ meta, sections, streaming, docType, accentColor, onUpdateSection }: Props) {
  const config     = getDocConfig(docType);
  const color      = accentColor ?? config.color;
  const hasContent = meta !== null || sections.length > 0;

  return (
    /* Warm desk canvas */
    <div style={{
      background: "var(--bg-canvas)",
      padding: "28px 16px 64px",
      minHeight: "100%",
    }}>
      {/* A4 page */}
      <div style={{
        background: "#fff",
        width: "100%",
        maxWidth: 640,
        margin: "0 auto",
        minHeight: 900,
        padding: "56px 64px 72px",
        boxShadow: "0 4px 24px rgba(80,60,40,0.22)",
        fontFamily: "var(--font-doc)",
        fontSize: "11pt",
        lineHeight: 1.65,
        color: "var(--text-primary)",
        /* Colored top border per doc type */
        borderTop: `4px solid ${color}`,
        position: "relative",
      }}>

        {/* Empty state */}
        {!hasContent && !streaming && (
          <div style={{ textAlign: "center", paddingTop: 80, color: "var(--text-muted)" }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>📄</div>
            <div style={{ fontSize: "10pt", fontFamily: "var(--font-ui)" }}>
              Discute avec l&apos;IA puis clique sur <strong>Construire</strong>
            </div>
          </div>
        )}

        {/* ── Cover page ── */}
        {meta && (
          <div style={{ marginBottom: 48, textAlign: "center" }}>
            {meta.etablissement && meta.etablissement !== "À compléter" && (
              <div style={{
                fontWeight: 700, fontSize: "13pt",
                textTransform: "uppercase", letterSpacing: 1.5,
                marginBottom: 4, fontFamily: "var(--font-doc)",
              }}>
                {meta.etablissement}
              </div>
            )}
            {meta.filiere && meta.filiere !== "À compléter" && (
              <div style={{ fontSize: "10pt", color: "var(--text-secondary)", marginBottom: 40, fontFamily: "var(--font-doc)" }}>
                {meta.filiere}
              </div>
            )}

            {/* Doc type title in brand color */}
            <div style={{
              color: color,
              fontWeight: 700,
              fontSize: "20pt",
              letterSpacing: 2,
              marginBottom: 6,
              fontFamily: "var(--font-doc)",
            }}>
              {config.coverTitle}
            </div>

            {meta.titre && meta.titre !== "À compléter" && (
              <div style={{
                fontWeight: 600, fontSize: "12pt",
                fontStyle: "italic", marginBottom: 40,
                fontFamily: "var(--font-doc)",
              }}>
                {meta.titre}
              </div>
            )}

            {/* Cover fields grid */}
            <div style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: "8px 16px",
              textAlign: "left",
              borderTop: "1px solid var(--border)",
              paddingTop: 20,
              marginTop: 20,
              fontSize: "10pt",
              fontFamily: "var(--font-doc)",
            }}>
              {config.coverFields.map(({ key, label }) => {
                const val = meta[key];
                if (!val || val === "À compléter") return null;
                return (
                  <div key={key}>
                    <span style={{ fontWeight: 600 }}>{label} : </span>
                    <span style={{ color: "var(--text-secondary)" }}>{val}</span>
                  </div>
                );
              })}
            </div>

            {sections.length > 0 && (
              <hr style={{ border: "none", borderTop: `2px solid ${color}`, marginTop: 40, opacity: 0.4 }} />
            )}
          </div>
        )}

        {/* ── Sections ── */}
        {sections.map(section => (
          <DocSection
            key={section.key}
            sectionKey={section.key}
            title={section.title}
            content={section.content}
            streaming={streaming}
            accentColor={color}
            onUpdate={onUpdateSection}
          />
        ))}
      </div>
    </div>
  );
}
