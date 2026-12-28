// Shown right away while the server collects the numbers from Vercel's API.
export default function Loading() {
  return (
    <div style={{ minHeight: "100vh", background: "var(--gradient-site)", display: "flex", alignItems: "center", justifyContent: "center", fontFamily: "var(--font-body)" }}>
      <p role="status" style={{ fontSize: 15, color: "var(--slate-600)" }}>
        Loading analytics…
      </p>
    </div>
  );
}
