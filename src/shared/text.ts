export function trunc(s: unknown, n: number): string {
  const t = String(s ?? "");
  return t.length > n ? t.slice(0, n) + " …" : t;
}

export function escapeHtml(s: unknown): string {
  return String(s).replace(/[&<>"]/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c] ?? c),
  );
}

export function fmtTime(ts?: string): string {
  if (!ts) return "";
  const d = new Date(ts);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleTimeString();
}
