// Styles and small pieces shared by the History and Feedback tabs.
import type { CSSProperties } from "react";

export const card: CSSProperties = {
  background: "rgba(255,255,255,0.92)",
  border: "1px solid var(--slate-200)",
  borderRadius: 16,
  boxShadow: "var(--shadow-card)",
  padding: "20px 22px",
};
export const control: CSSProperties = {
  border: "1px solid var(--slate-200)",
  background: "#fff",
  borderRadius: 10,
  padding: "8px 12px",
  fontSize: 13,
  fontWeight: 600,
  fontFamily: "var(--font-body)",
  color: "var(--bsp-ink)",
};
export const muted: CSSProperties = { fontSize: 12.5, color: "var(--slate-500)" };

export function pill(active: boolean): CSSProperties {
  return {
    border: "none",
    cursor: "pointer",
    padding: "6px 14px",
    borderRadius: 999,
    fontSize: 13,
    fontWeight: 600,
    fontFamily: "var(--font-body)",
    background: active ? "#fff" : "transparent",
    color: active ? "var(--bsp-ink)" : "var(--slate-500)",
    boxShadow: active ? "var(--shadow-sm)" : "none",
  };
}

export function Bar({ label, value, note, pctW, mono }: { label: string; value: string; note?: string; pctW: string; mono?: boolean }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, fontSize: 13 }}>
        <span title={label} style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", fontFamily: mono ? "var(--font-mono)" : undefined }}>
          {label}
        </span>
        {note && <span style={{ fontSize: 12, color: "var(--slate-500)" }}>{note}</span>}
        <span style={{ fontWeight: 700 }}>{value}</span>
      </div>
      <div style={{ height: 6, borderRadius: 999, background: "var(--slate-100)", overflow: "hidden" }}>
        <div style={{ height: "100%", borderRadius: 999, background: "var(--bsp-blue)", width: pctW }} />
      </div>
    </div>
  );
}
