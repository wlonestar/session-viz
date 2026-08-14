import { useLayoutEffect, useRef } from "react";
import { STATES } from "./states";
import { transitions } from "./parse";
import type { PiStep } from "./types";

const NS = "http://www.w3.org/2000/svg";

function el(tag: string, attrs: Record<string, string | number>): SVGElement {
  const n = document.createElementNS(NS, tag);
  for (const k in attrs) n.setAttribute(k, String(attrs[k]));
  return n;
}

function drawGraph(svg: SVGSVGElement, steps: PiStep[], cur: number): number {
  svg.innerHTML = "";
  const counts = new Map<string, number>();
  for (let i = 0; i <= cur && i < steps.length; i++) {
    counts.set(steps[i].state, (counts.get(steps[i].state) || 0) + 1);
  }

  const defs = el("defs", {});
  svg.appendChild(defs);
  for (const key of Object.keys(STATES) as (keyof typeof STATES)[]) {
    const mk = el("marker", {
      id: "ah-" + key,
      viewBox: "0 0 10 10",
      refX: "9",
      refY: "5",
      markerWidth: "8",
      markerHeight: "8",
      orient: "auto-start-reverse",
      markerUnits: "userSpaceOnUse",
    });
    mk.appendChild(el("path", { d: "M0,0 L10,5 L0,10 z", fill: STATES[key].hex }));
    defs.appendChild(mk);
  }

  const trans = transitions(steps, cur);
  const maxW = Math.max(1, ...trans.values());
  let hotEdge: string | null = null;
  if (cur > 0 && cur < steps.length) hotEdge = steps[cur - 1].state + "|" + steps[cur].state;

  for (const [k, w] of trans) {
    const [a, b] = k.split("|") as [keyof typeof STATES, keyof typeof STATES];
    const A = STATES[a].pos,
      B = STATES[b].pos;
    const col = STATES[b].hex;
    const sw = 1 + 4.5 * Math.sqrt(w / maxW);
    let path: string, lx: number, ly: number;
    if (a === b) {
      const [x, y] = A,
        r = 26 + sw;
      path = `M ${x - 16} ${y - 14} C ${x - r * 1.6} ${y - r * 2.1}, ${x + r * 1.6} ${y - r * 2.1}, ${x + 16} ${y - 14}`;
      lx = x;
      ly = y - r * 2.05;
    } else {
      const dx = B[0] - A[0],
        dy = B[1] - A[1];
      const len = Math.hypot(dx, dy) || 1,
        ux = dx / len,
        uy = dy / len;
      const R = 26;
      const sx = A[0] + ux * R,
        sy = A[1] + uy * R,
        ex = B[0] - ux * (R + 9),
        ey = B[1] - uy * (R + 9);
      const bend = (a < b ? 1 : -1) * Math.min(46, len * 0.18);
      const mx = (sx + ex) / 2 - uy * bend,
        my = (sy + ey) / 2 + ux * bend;
      path = `M ${sx} ${sy} Q ${mx} ${my} ${ex} ${ey}`;
      const t = 0.5;
      lx = (1 - t) * (1 - t) * sx + 2 * (1 - t) * t * mx + t * t * ex;
      ly = (1 - t) * (1 - t) * sy + 2 * (1 - t) * t * my + t * t * ey;
    }
    const p = el("path", {
      d: path,
      class: "edge" + (k === hotEdge ? " hot" : ""),
      stroke: col,
      "stroke-width": sw,
      "marker-end": `url(#ah-${b})`,
    });
    (p as SVGElement).style.color = col;
    svg.appendChild(p);
    const label = el("text", { x: lx, y: ly, class: "elabel", "text-anchor": "middle" });
    label.textContent = String(w);
    svg.appendChild(label);
  }

  const curState = steps[cur] ? steps[cur].state : null;
  for (const key of Object.keys(STATES) as (keyof typeof STATES)[]) {
    const S = STATES[key],
      [x, y] = S.pos,
      n = counts.get(key) || 0;
    if (n === 0 && key !== "user") continue;
    const g = el("g", { class: "node" });
    const isCur = key === curState;
    if (isCur) {
      g.appendChild(
        el("circle", {
          cx: x,
          cy: y,
          r: 34,
          fill: "none",
          stroke: S.hex,
          "stroke-width": 1.4,
          "stroke-dasharray": "4 4",
          opacity: 0.9,
        }),
      );
    }
    g.appendChild(
      el("circle", {
        cx: x,
        cy: y,
        r: 26,
        fill: "var(--panel2)",
        stroke: S.hex,
        "stroke-width": isCur ? 3 : 1.6,
        opacity: n ? 1 : 0.25,
      }),
    );
    const t1 = el("text", { x, y: y + 4, class: "nlabel", "text-anchor": "middle", "font-size": "10.5" });
    t1.textContent = S.short;
    g.appendChild(t1);
    const t2 = el("text", { x, y: y + 44, class: "ncount", "text-anchor": "middle" });
    t2.textContent = S.label + (n ? ` · ${n}×` : "");
    g.appendChild(t2);
    if (isCur) {
      const dot = el("circle", { cx: x + 20, cy: y - 20, r: 5, fill: S.hex });
      const anim = el("animate", {
        attributeName: "opacity",
        values: "1;.2;1",
        dur: "1.2s",
        repeatCount: "indefinite",
      });
      dot.appendChild(anim);
      g.appendChild(dot);
    }
    svg.appendChild(g);
  }
  return [...trans.values()].reduce((a, b) => a + b, 0);
}

export function Graph(props: { steps: PiStep[]; cur: number; onTrans: (n: number) => void }) {
  const ref = useRef<SVGSVGElement>(null);
  useLayoutEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    props.onTrans(drawGraph(svg, props.steps, props.cur));
  }, [props.steps, props.cur, props.onTrans]);
  return <svg id="graph" ref={ref} viewBox="0 0 640 470" preserveAspectRatio="xMidYMid meet" />;
}
