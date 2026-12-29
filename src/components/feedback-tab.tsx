"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { fmtNum } from "@/lib/chart-math";
import { downloadCsv } from "@/lib/csv";
import {
  APPS,
  APP_LABELS,
  AUDIENCES,
  AUDIENCE_LABELS,
  MIN_ANSWERS,
  RANGE_DAYS,
  RATINGS,
  RATING_LABELS,
  buildFeedbackView,
  commentsCsv,
  contextLabel,
  countsCsv,
  filterFeedback,
  pct,
  tagLabel,
  type FeedbackData,
  type FeedbackFilter,
  type FeedbackRange,
  type Rating,
  type Totals,
} from "@/lib/feedback-math";
import { daysBetween, pickGrain, toBuckets } from "@/lib/history-math";
import { Bar, card, control, muted, pill } from "@/components/dashboard-ui";

const RANGES: { id: FeedbackRange; label: string }[] = [
  { id: "7d", label: "7d" },
  { id: "30d", label: "30d" },
  { id: "90d", label: "90d" },
  { id: "1y", label: "1y" },
];
// Blue for good and coral for bad, with gray in the middle. Told apart by people with color blindness.
const COLORS: Record<Rating, string> = { up: "var(--bsp-blue)", meh: "var(--slate-400)", down: "var(--bsp-coral)" };
const CHART_HEIGHT = 220;
const COMMENTS_SHOWN = 20;

const fmtDay = (day: string, withYear = false) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { timeZone: "UTC", month: "short", day: "numeric", ...(withYear ? { year: "numeric" } : {}) });
const fmtSpan = (start: string, end: string) => (start === end ? fmtDay(start, true) : `${fmtDay(start)} to ${fmtDay(end, true)}`);
const answers = (n: number) => `${fmtNum(n)} ${n === 1 ? "answer" : "answers"}`;

function Legend() {
  return (
    <div style={{ display: "flex", gap: 18, alignItems: "center" }}>
      {RATINGS.map((r) => (
        <span key={r} style={{ ...muted, display: "inline-flex", alignItems: "center", gap: 7 }}>
          <span style={{ width: 10, height: 10, borderRadius: 3, background: COLORS[r] }} />
          {RATING_LABELS[r]}
        </span>
      ))}
    </div>
  );
}

function CardTitle({ title, note }: { title: string; note?: string }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontWeight: 700, fontSize: 15 }}>{title}</div>
      {note && <div style={muted}>{note}</div>}
    </div>
  );
}

const breakdown = (t: Totals) => RATINGS.map((r) => `${RATING_LABELS[r]} ${fmtNum(t[r])}`).join(", ");

/** One bar split into good, okay and not great, always full width. */
function SplitBar({ label, detail, totals }: { label: string; detail?: string; totals: Totals }) {
  return (
    <div title={breakdown(totals)} style={{ display: "flex", flexDirection: "column", gap: 5 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 10, fontSize: 13 }}>
        <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {label}
          {detail && <span style={{ color: "var(--slate-500)" }}> · {detail}</span>}
        </span>
        <span style={{ fontSize: 12, color: "var(--slate-500)" }}>{answers(totals.total)}</span>
        <span style={{ fontWeight: 700 }}>{pct(totals.up, totals.total)}% good</span>
      </div>
      <div role="img" aria-label={breakdown(totals)} style={{ display: "flex", gap: 2, height: 8, borderRadius: 4, overflow: "hidden" }}>
        {RATINGS.map((r) => totals[r] > 0 && <div key={r} style={{ flexGrow: totals[r], flexBasis: 0, background: COLORS[r] }} />)}
      </div>
    </div>
  );
}

type TrendPoint = Totals & { start: string; end: string };

/** A column per day, week or month, split by rating. */
function TrendColumns({ points }: { points: TrendPoint[] }) {
  const [active, setActive] = useState<number | null>(null);
  // An even top keeps the halfway label a whole number of answers.
  const most = Math.max(2, ...points.map((p) => p.total));
  const top = most + (most % 2);
  const labelCount = Math.min(points.length, 5);
  const labels = Array.from({ length: labelCount }, (_, i) => points[labelCount > 1 ? Math.round((i * (points.length - 1)) / (labelCount - 1)) : 0]);
  const shown = active === null ? null : points[active];
  const left = active === null ? 0 : ((active + 0.5) / points.length) * 100;

  return (
    <div style={{ display: "flex", gap: 12 }}>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", height: CHART_HEIGHT, textAlign: "right", minWidth: 24, fontSize: 11, lineHeight: 1, color: "var(--slate-500)" }}>
        {[top, top / 2, 0].map((n) => (
          <span key={n}>{fmtNum(n)}</span>
        ))}
      </div>
      <div style={{ flex: 1, minWidth: 0, position: "relative" }}>
        <div
          onMouseLeave={() => setActive(null)}
          style={{ display: "flex", height: CHART_HEIGHT, borderBottom: "1px solid var(--slate-300)", background: "linear-gradient(var(--slate-200), var(--slate-200)) 0 0 / 100% 1px no-repeat, linear-gradient(var(--slate-200), var(--slate-200)) 0 50% / 100% 1px no-repeat" }}
        >
          {points.map((p, i) => (
            <div
              key={p.start}
              onMouseEnter={() => setActive(i)}
              onClick={() => setActive(i)}
              style={{ flex: 1, minWidth: 0, display: "flex", justifyContent: "center", alignItems: "flex-end", background: active === i ? "var(--bsp-blue-50)" : "transparent" }}
            >
              <div style={{ width: "70%", maxWidth: 28, height: `${(p.total / top) * 100}%`, display: "flex", flexDirection: "column-reverse", gap: 2, borderRadius: "4px 4px 0 0", overflow: "hidden" }}>
                {RATINGS.map((r) => p[r] > 0 && <div key={r} style={{ flexGrow: p[r], flexBasis: 0, background: COLORS[r] }} />)}
              </div>
            </div>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
          {labels.map((p) => (
            <span key={p.start} style={{ fontSize: 11, color: "var(--slate-500)" }}>
              {fmtDay(p.start)}
            </span>
          ))}
        </div>
        {shown && (
          <div
            className="chart-tooltip"
            style={{ position: "absolute", top: 8, left: `${left}%`, transform: `translateX(${left < 20 ? "0" : left > 80 ? "-100%" : "-50%"})`, background: "var(--slate-900)", color: "#fff", borderRadius: 8, padding: "8px 10px", fontSize: 12, lineHeight: 1.5, pointerEvents: "none", whiteSpace: "nowrap", boxShadow: "var(--shadow-card)", zIndex: 5 }}
          >
            <div style={{ fontWeight: 700 }}>{fmtSpan(shown.start, shown.end)}</div>
            {shown.total === 0
              ? "No answers"
              : RATINGS.map((r) => (
                  <div key={r} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <span style={{ width: 7, height: 7, borderRadius: 999, background: COLORS[r] }} />
                    {RATING_LABELS[r]}: {fmtNum(shown[r])}
                  </div>
                ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Select<T extends string>({ label, value, all, options, onChange }: { label: string; value: T | "all"; all: string; options: readonly { id: T; name: string }[]; onChange: (v: T | "all") => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as T | "all")} style={control}>
      <option value="all">{all}</option>
      {options.map((o) => (
        <option key={o.id} value={o.id}>
          {o.name}
        </option>
      ))}
    </select>
  );
}

function Message({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div style={{ ...card, padding: "36px 28px", textAlign: "center" }}>
      <div style={{ fontWeight: 700, fontSize: 17, marginBottom: 6 }}>{title}</div>
      <div style={{ fontSize: 13.5, lineHeight: 1.6, color: "var(--slate-600)" }}>{children}</div>
    </div>
  );
}

export default function FeedbackTab() {
  const [range, setRange] = useState<FeedbackRange>("30d");
  const [filter, setFilter] = useState<FeedbackFilter>({ app: "all", audience: "all" });
  const [result, setResult] = useState<{ range: FeedbackRange; data: FeedbackData | null; error: string | null } | null>(null);
  const [allComments, setAllComments] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/feedback?range=${range}`)
      .then(async (r) => {
        const body = await r.json();
        if (!r.ok) throw new Error(body.error);
        return body as FeedbackData;
      })
      .then(
        (data) => !cancelled && setResult({ range, data, error: null }),
        (err: Error) => !cancelled && setResult({ range, data: null, error: err.message || "Couldn't load feedback." })
      );
    return () => {
      cancelled = true;
    };
  }, [range]);

  const loading = result?.range !== range;
  const data = result?.data ?? null;
  const shown = useMemo(() => {
    if (!data) return null;
    const { counts, comments } = filterFeedback(data, filter);
    const days = daysBetween(data.from, data.to);
    const grain = pickGrain(days.length);
    return { counts, comments, grain, view: buildFeedbackView(counts, toBuckets(days, grain)) };
  }, [data, filter]);

  function save(kind: "ratings" | "comments") {
    if (!data || !shown) return;
    const names = [filter.app, filter.audience].filter((f) => f !== "all").map((f) => `-${f}`).join("");
    const rows = kind === "ratings" ? countsCsv(shown.counts) : commentsCsv(shown.comments);
    downloadCsv(rows, `feedback-${kind}${names}-${data.from}-to-${data.to}.csv`);
  }
  const exportButton = (kind: "ratings" | "comments", label: string) => {
    const ready = !loading && Boolean(kind === "ratings" ? shown?.counts.length : shown?.comments.length);
    return (
      <button disabled={!ready} onClick={() => save(kind)} style={{ ...control, cursor: ready ? "pointer" : "default", opacity: ready ? 1 : 0.5 }}>
        {label}
      </button>
    );
  };

  const totals = shown?.view.totals;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: "0 0 6px", fontWeight: 700, fontSize: 26, lineHeight: 1, fontFamily: "var(--font-heading)", letterSpacing: "-0.02em" }}>Feedback</h1>
          <div style={muted}>{data ? `${fmtSpan(data.from, data.to)}, anonymous` : "Anonymous ratings from the Koda apps"}</div>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <Select label="App" value={filter.app} all="All apps" options={APPS.map((id) => ({ id, name: APP_LABELS[id] }))} onChange={(app) => setFilter((f) => ({ ...f, app }))} />
          <Select label="Who answered" value={filter.audience} all="Everyone" options={AUDIENCES.map((id) => ({ id, name: AUDIENCE_LABELS[id] }))} onChange={(audience) => setFilter((f) => ({ ...f, audience }))} />
          <div className="pill-group" style={{ display: "inline-flex", background: "var(--slate-100)", borderRadius: 999, padding: 3, gap: 2 }}>
            {RANGES.map((r) => (
              <button key={r.id} className="pill-btn" aria-pressed={range === r.id} onClick={() => setRange(r.id)} style={pill(range === r.id)}>
                {r.label}
              </button>
            ))}
          </div>
          {exportButton("ratings", "Export ratings")}
          {exportButton("comments", "Export comments")}
        </div>
      </div>

      {result?.error && !loading ? (
        <div role="alert" style={{ ...card, fontSize: 14 }}>{result.error} Try again in a minute.</div>
      ) : !data || !shown || !totals ? (
        <div style={{ ...muted, padding: "48px 0", textAlign: "center" }}>Loading feedback…</div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16, opacity: loading ? 0.6 : 1, transition: "opacity .15s var(--ease-smooth)" }}>
          {data.counts.length === 0 && data.comments.length === 0 ? (
            <Message title={`No feedback in the last ${RANGE_DAYS[result!.range]} days`}>
              Koda Live, Koda Studio and Koda Learn save feedback here when their <code>FIREBASE_SERVICE_ACCOUNT</code> is for the Firebase project <b>{data.project}</b>.
            </Message>
          ) : totals.total === 0 && shown.comments.length === 0 ? (
            <Message title="Nothing matches these filters">Try another app or a longer time range.</Message>
          ) : (
            <>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 16 }} className="kpi-grid">
                {[
                  { label: "Answers", value: fmtNum(totals.total), note: "" },
                  ...RATINGS.map((r) => ({ label: RATING_LABELS[r], value: `${pct(totals[r], totals.total)}%`, note: answers(totals[r]) })),
                ].map((k) => (
                  <div key={k.label} style={{ ...card, padding: "18px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
                    <span style={{ fontSize: 13, color: "var(--slate-500)", fontWeight: 500 }}>{k.label}</span>
                    <span style={{ fontWeight: 700, fontSize: 30, lineHeight: 1, fontFamily: "var(--font-heading)", letterSpacing: "-0.02em" }}>{k.value}</span>
                    {k.note && <span style={muted}>{k.note}</span>}
                  </div>
                ))}
              </div>

              <div style={card}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 18, flexWrap: "wrap" }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 17 }}>Ratings over time</div>
                    <div style={muted}>{shown.grain === "day" ? "Answers per day" : "Answers per week. The first week can cover fewer days."}</div>
                  </div>
                  <Legend />
                </div>
                <TrendColumns points={shown.view.trend} />
              </div>

              <div className="feedback-grid">
                <div style={card}>
                  <CardTitle title="By app" />
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    {shown.view.apps.map((a) => (
                      <SplitBar key={a.app} label={APP_LABELS[a.app]} totals={a} />
                    ))}
                  </div>
                </div>
                <div style={card}>
                  <CardTitle title="Reasons picked" note="Picking a reason is optional." />
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    {shown.view.tags.map((t) => (
                      <Bar key={t.tag} label={tagLabel(t.tag)} value={fmtNum(t.count)} pctW={`${pct(t.count, shown.view.tags[0].count)}%`} />
                    ))}
                    {shown.view.tags.length === 0 && <span style={muted}>Nobody picked a reason.</span>}
                  </div>
                </div>
                <div style={card}>
                  <CardTitle title="Needs a look" note={`Lowest rated first, with at least ${MIN_ANSWERS} answers.`} />
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    {shown.view.lowest.map((p) => (
                      <SplitBar key={`${p.app} ${p.context}`} label={contextLabel(p.context)} detail={APP_LABELS[p.app]} totals={p} />
                    ))}
                    {shown.view.lowest.length === 0 && <span style={muted}>Nothing stands out yet.</span>}
                  </div>
                </div>
              </div>

              {filter.audience !== "student" && (
                <div style={card}>
                  <CardTitle title="Facilitator comments" note="Students can't write comments." />
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    {(allComments ? shown.comments : shown.comments.slice(0, COMMENTS_SHOWN)).map((c, i) => (
                      <div key={i} style={{ borderLeft: `3px solid ${COLORS[c.rating]}`, paddingLeft: 12 }}>
                        <div style={{ fontSize: 14, lineHeight: 1.5, whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{c.comment}</div>
                        <div style={muted}>
                          {[RATING_LABELS[c.rating], c.tag && tagLabel(c.tag), contextLabel(c.context), fmtDay(c.day, true)].filter(Boolean).join(" · ")}
                        </div>
                      </div>
                    ))}
                    {shown.comments.length === 0 && <span style={muted}>No comments.</span>}
                    {!allComments && shown.comments.length > COMMENTS_SHOWN && (
                      <button onClick={() => setAllComments(true)} style={{ ...control, cursor: "pointer", alignSelf: "flex-start" }}>
                        Show all {fmtNum(shown.comments.length)}
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
          <div style={{ ...muted, lineHeight: 1.6 }}>
            {data.truncated && "There was too much feedback to load at once, so the oldest answers in this range are missing. "}
            Days are in UTC. Feedback is deleted after 365 days. Files you download aren&apos;t deleted for you, so remove them when you&apos;re done.
          </div>
        </div>
      )}
    </div>
  );
}
