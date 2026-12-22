"use client";

import { useEffect, useState } from "react";
import { PUBLIC_METRICS, type PublicMetricKey } from "@/lib/public-metrics";
import type { PublicStatsAdmin, SwitchSaved } from "@/app/api/settings/public-stats/route";
import { fmtNum } from "@/lib/chart-math";

const ENDPOINT = "/api/public-stats";

async function readJson(res: Response) {
  const body = await res.json();
  if (!res.ok) throw new Error(body.error);
  return body;
}

export default function SettingsTab() {
  const [settings, setSettings] = useState<PublicStatsAdmin | null>(null);
  const [saving, setSaving] = useState<PublicMetricKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/settings/public-stats")
      .then(readJson)
      .then(
        (body: PublicStatsAdmin) => !cancelled && setSettings(body),
        (err: Error) => !cancelled && setError(err.message || "Couldn't load settings.")
      );
    return () => {
      cancelled = true;
    };
  }, []);

  // The switch moves only once the save is confirmed, so it never shows a state that isn't real.
  async function toggle(metric: PublicMetricKey, on: boolean) {
    setSaving(metric);
    setError(null);
    try {
      const saved: SwitchSaved = await readJson(
        await fetch("/api/settings/public-stats", {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ metric, on }),
        })
      );
      setSettings((s) => s && { ...s, switches: { ...s.switches, [saved.metric]: saved.on }, updatedBy: saved.updatedBy, updatedAt: saved.updatedAt });
    } catch (err) {
      setError(`Couldn't confirm that change. Reload to see what's saved. ${err instanceof Error ? err.message : ""}`);
    } finally {
      setSaving(null);
    }
  }

  return (
    <div style={{ maxWidth: 720, margin: "0 auto", display: "flex", flexDirection: "column", gap: 18 }}>
      <div>
        <h1 style={{ margin: "0 0 10px", fontWeight: 700, fontSize: 26, lineHeight: 1, fontFamily: "var(--font-heading)", letterSpacing: "-0.02em" }}>Public stats</h1>
        <p style={{ margin: 0, fontSize: 14, lineHeight: 1.6, color: "var(--slate-600)" }}>
          Totals you turn on can be read by anyone, without signing in, at{" "}
          <a href={ENDPOINT} target="_blank" rel="noreferrer" style={{ fontFamily: "var(--font-mono)", fontSize: 13, color: "var(--bsp-blue)" }}>
            {ENDPOINT}
          </a>
          . Changes show up there within about a minute.
        </p>
      </div>

      {error && (
        <div role="alert" style={{ background: "#fff", border: "1px solid var(--danger)", borderRadius: 12, padding: "12px 16px", fontSize: 13.5 }}>
          {error}
        </div>
      )}

      {!settings && !error && <div style={{ padding: "32px 0", textAlign: "center", fontSize: 13.5, color: "var(--slate-500)" }}>Loading settings…</div>}

      {settings && (
        <div style={{ background: "rgba(255,255,255,0.92)", border: "1px solid var(--slate-200)", borderRadius: 16, boxShadow: "var(--shadow-card)", padding: "4px 22px" }}>
          {PUBLIC_METRICS.map((m, i) => {
            const on = settings.switches[m.key];
            const value = settings.totals?.[m.key] ?? null;
            return (
              <div key={m.key} style={{ display: "flex", alignItems: "center", gap: 16, padding: "16px 0", borderTop: i ? "1px solid var(--slate-100)" : "none" }}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div id={`metric-${m.key}`} style={{ fontWeight: 600, fontSize: 14.5 }}>{m.label}</div>
                  <div style={{ fontSize: 12.5, color: "var(--slate-500)", marginTop: 2 }}>{m.detail}</div>
                </div>
                <span style={{ fontSize: value === null ? 12.5 : 15, fontWeight: value === null ? 500 : 700, color: value === null ? "var(--slate-500)" : "var(--bsp-ink)", whiteSpace: "nowrap" }}>
                  {value === null ? settings.totals ? "Nothing saved yet" : "Value unavailable" : fmtNum(value)}
                </span>
                <button
                  role="switch"
                  aria-checked={on}
                  aria-labelledby={`metric-${m.key}`}
                  disabled={saving !== null}
                  onClick={() => toggle(m.key, !on)}
                  style={{
                    position: "relative",
                    width: 44,
                    height: 26,
                    flexShrink: 0,
                    border: "none",
                    borderRadius: 999,
                    cursor: saving ? "wait" : "pointer",
                    background: on ? "var(--bsp-blue)" : "var(--slate-300)",
                    opacity: saving === m.key ? 0.5 : 1,
                    transition: "background .15s var(--ease-smooth)",
                  }}
                >
                  <span style={{ position: "absolute", top: 3, left: on ? 21 : 3, width: 20, height: 20, borderRadius: 999, background: "#fff", boxShadow: "var(--shadow-sm)", transition: "left .15s var(--ease-smooth)" }} />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {settings?.updatedAt && (
        <div style={{ fontSize: 12.5, color: "var(--slate-500)" }}>
          Last changed by {settings.updatedBy} on {new Date(settings.updatedAt).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
        </div>
      )}
    </div>
  );
}
