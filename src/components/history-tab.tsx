"use client";

import { useEffect, useState, type CSSProperties } from "react";
import type { HistoryChart, HistoryPreset, HistoryViewModel } from "@/lib/history-view";
import { deltaStyle, deltaText } from "@/lib/chart-math";
import TrendChart from "@/components/trend-chart";

const PRESETS: { id: HistoryPreset; label: string }[] = [
  { id: "30d", label: "30d" },
  { id: "90d", label: "90d" },
  { id: "1y", label: "1y" },
  { id: "all", label: "All time" },
];
const GRAIN_LABEL = {
  day: "Daily",
  week: "Weekly. The first point can cover fewer days.",
  month: "Monthly. The first and last points can cover fewer days.",
};

const card: CSSProperties = {
  background: "rgba(255,255,255,0.92)",
  border: "1px solid var(--slate-200)",
  borderRadius: 16,
  boxShadow: "var(--shadow-card)",
  padding: "20px 22px",
};
const control: CSSProperties = {
  border: "1px solid var(--slate-200)",
  background: "#fff",
  borderRadius: 10,
  padding: "8px 12px",
  fontSize: 13,
  fontWeight: 600,
  fontFamily: "var(--font-body)",
  color: "var(--bsp-ink)",
};
const muted: CSSProperties = { fontSize: 12.5, color: "var(--slate-500)" };

function pill(active: boolean): CSSProperties {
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

function downloadCsv(rows: string[][], name: string) {
  const csv = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

function Bar({ label, value, note, pctW, mono }: { label: string; value: string; note?: string; pctW: string; mono?: boolean }) {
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

function ChartCard({ chart, subtitle }: { chart: HistoryChart & { title: string }; subtitle: string }) {
  return (
    <div style={card}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 18, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontWeight: 700, fontSize: 17 }}>{chart.title}</div>
          <div style={muted}>{subtitle}</div>
        </div>
        {chart.series.length > 1 && (
          <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
            {[...chart.series].reverse().map((s) => (
              <span key={s.key} style={{ ...muted, display: "inline-flex", alignItems: "center", gap: 7 }}>
                <span style={{ width: 10, height: 10, borderRadius: 3, background: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
        )}
      </div>
      <div style={{ display: "flex", gap: 12 }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: 260, padding: "2px 0 0", textAlign: "right", minWidth: 32 }}>
          {chart.grid.map((g, i) => (
            <span key={i} style={{ fontSize: 11, color: "var(--slate-500)" }}>
              {g.label}
            </span>
          ))}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <TrendChart viewBoxWidth={chart.width} viewBoxHeight={chart.height} displayHeight={260} grid={chart.grid} rows={chart.rows} series={chart.series} />
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
            {chart.xlabels.map((label, i) => (
              <span key={i} style={{ fontSize: 11, color: "var(--slate-500)" }}>
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HistoryTab() {
  const [source, setSource] = useState("all");
  const [preset, setPreset] = useState<HistoryPreset | null>("90d");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [vm, setVm] = useState<HistoryViewModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadedQuery, setLoadedQuery] = useState("");

  const customReady = from !== "" && to !== "" && from <= to;
  const rangeQuery = preset ? `range=${preset}` : customReady ? `from=${from}&to=${to}` : null;
  const query = rangeQuery && `source=${encodeURIComponent(source)}&${rangeQuery}`;
  const loading = query !== null && loadedQuery !== query;

  useEffect(() => {
    if (!query) return;
    let cancelled = false;
    fetch(`/api/history?${query}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error);
        return body as HistoryViewModel;
      })
      .then(
        (body) => {
          if (cancelled) return;
          setVm(body);
          setError(null);
          setLoadedQuery(query);
        },
        (err: Error) => {
          if (cancelled) return;
          setError(err.message || "Couldn't load saved history.");
          setLoadedQuery(query);
        }
      );
    return () => {
      cancelled = true;
    };
  }, [query]);

  // Typing a date switches to a custom range that starts from what's on screen.
  function editDate(side: "from" | "to", value: string) {
    if (preset) {
      setFrom(vm?.data?.from ?? "");
      setTo(vm?.data?.to ?? "");
      setPreset(null);
    }
    (side === "from" ? setFrom : setTo)(value);
  }

  const data = vm?.data ?? null;
  // After a failed load or half-typed dates, `data` still belongs to the previous selection.
  const canExport = data !== null && query !== null && !loading && !error;
  const missing = data ? data.totalDays - data.savedDays : 0;
  const shownFrom = preset ? (data?.from ?? "") : from;
  const shownTo = preset ? (data?.to ?? "") : to;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: "0 0 6px", fontWeight: 700, fontSize: 26, lineHeight: 1, fontFamily: "var(--font-heading)", letterSpacing: "-0.02em" }}>History</h1>
          <div style={muted}>{data ? `${data.windowLabel}, saved in Firebase` : "Saved in Firebase"}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <select aria-label="What to show" value={source} onChange={(e) => setSource(e.target.value)} style={control}>
            <option value="all">All sites</option>
            {vm?.sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
            <option value="youtube">YouTube</option>
          </select>
          <div className="pill-group" style={{ display: "inline-flex", background: "var(--slate-100)", borderRadius: 999, padding: 3, gap: 2 }}>
            {PRESETS.map((p) => (
              <button key={p.id} className="pill-btn" aria-pressed={preset === p.id} onClick={() => setPreset(p.id)} style={pill(preset === p.id)}>
                {p.label}
              </button>
            ))}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input type="date" aria-label="From" value={shownFrom} min={vm?.firstSaved ?? undefined} max={shownTo || vm?.lastDay} onChange={(e) => editDate("from", e.target.value)} style={control} />
            <span style={muted}>to</span>
            <input type="date" aria-label="To" value={shownTo} min={shownFrom || undefined} max={vm?.lastDay} onChange={(e) => editDate("to", e.target.value)} style={control} />
          </div>
          <button disabled={!canExport} onClick={() => data && downloadCsv(data.csv, `history-${data.from}-to-${data.to}.csv`)} style={{ ...control, cursor: "pointer", opacity: canExport ? 1 : 0.5 }}>
            Export CSV
          </button>
        </div>
      </div>

      {error && !loading ? (
        <div role="alert" style={{ ...card, fontSize: 14 }}>{error} Try again in a minute.</div>
      ) : !vm ? (
        <div style={{ ...muted, padding: "48px 0", textAlign: "center" }}>Loading saved history…</div>
      ) : !data ? (
        <div style={{ ...card, padding: "36px 28px", textAlign: "center", opacity: loading ? 0.6 : 1 }}>
          <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 6 }}>{vm.firstSaved ? "Nothing saved for these dates" : "No history saved yet"}</div>
          <div style={{ fontSize: 13.5, color: "var(--slate-600)" }}>
            {vm.firstSaved ? `The earliest saved day is ${vm.firstSaved}.` : "The daily snapshot fills this in. The first day shows up after its next run."}
          </div>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16, opacity: loading ? 0.6 : 1, transition: "opacity .15s var(--ease-smooth)" }}>
          {data.kpis.length > 0 && <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16 }} className="kpi-grid">
            {data.kpis.map((k) => (
              <div key={k.label} style={{ ...card, padding: "18px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
                <span style={{ fontSize: 13, color: "var(--slate-500)", fontWeight: 500 }}>{k.label}</span>
                <span style={{ fontWeight: 700, fontSize: 30, lineHeight: 1, fontFamily: "var(--font-heading)", letterSpacing: "-0.02em" }}>{k.value}</span>
                {k.delta !== null && (
                  <span style={deltaStyle(k.delta >= 0)}>
                    {deltaText(k.delta)} <span style={{ color: "var(--slate-500)", fontWeight: 500 }}>vs. the {data.totalDays} days before</span>
                  </span>
                )}
              </div>
            ))}
          </div>}

          {data.charts.map((c) => (
            <ChartCard key={c.title} chart={c} subtitle={GRAIN_LABEL[data.grain]} />
          ))}

          {data.siteTotals.length > 0 && (
            <div style={card}>
              <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 14 }}>Visitors by site</div>
              <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
                {data.siteTotals.map((s) => (
                  <Bar key={s.name} label={s.name} value={s.valueFmt} pctW={s.pctW} note={s.saved < data.totalDays ? `${s.saved} of ${data.totalDays} days saved` : undefined} />
                ))}
              </div>
            </div>
          )}

          {data.lists.length > 0 && (
            <div className="history-lists">
              {data.lists.map((l) => (
                <div key={l.title} style={card}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 14 }}>
                    <span style={{ fontWeight: 700, fontSize: 15 }}>{l.title}</span>
                    <span style={{ fontSize: 12, color: "var(--slate-500)" }}>{l.unit}</span>
                  </div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {l.items.map((it) => (
                      <Bar key={it.label} label={it.label} value={it.valueFmt} note={`${it.share}%`} pctW={it.pctW} mono={l.title === "Top pages"} />
                    ))}
                    {l.items.length === 0 && <span style={muted}>Nothing recorded.</span>}
                  </div>
                </div>
              ))}
            </div>
          )}

          <div style={{ ...muted, lineHeight: 1.6 }}>
            {missing > 0 && `${missing} of these ${data.totalDays} days ${missing === 1 ? "has" : "have"} nothing saved, so ${missing === 1 ? "it's" : "they're"} left out of the totals. `}
            {source !== "youtube" && "Visitors are counted once per day, so someone who comes back on another day counts again. "}
            {data.truncated && "On the busiest days, only the top 100 entries of each list were saved."}
          </div>
        </div>
      )}
    </div>
  );
}
