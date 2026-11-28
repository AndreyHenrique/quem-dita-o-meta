// Barras: campeões dos jogadores que passam pelos filtros das coordenadas paralelas.
// Responde ao brush dos eixos e, ao clicar numa barra, filtra os outros gráficos pelo campeão.
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import { C, showTip, moveTip, hideTip, widthOf, hbarPath } from "../ui.js";

export function poolBars(el, { champions, onSelect }) {
  const row = 24, bh = 14, m = { t: 4, r: 44, b: 6, l: 112 };
  const svg = d3.select(el).append("svg");

  function render({ players, selected, playerChamps }) {
    const W = widthOf(el);
    const who = new Map();
    for (const p of players) for (const c of p.champs) {
      if (c < 0) continue;
      if (!who.has(c)) who.set(c, []);
      who.get(c).push(p.name);
    }
    const all = [...who].map(([c, names]) => ({ c, n: names.length, names }))
      .sort((a, b) => b.n - a.n || champions[a.c].n.localeCompare(champions[b.c].n));
    const data = all.slice(0, 12);
    const sel = all.find(d => d.c === selected);
    if (sel && !data.includes(sel)) data[data.length - 1] = sel;
    const H = m.t + m.b + Math.max(1, data.length) * row;
    svg.attr("width", W).attr("height", H);
    const x = d3.scaleLinear().domain([0, d3.max(data, d => d.n) || 1]).range([m.l, W - m.r]);
    svg.selectAll("text.empty").data(data.length ? [] : [0]).join("text").attr("class", "empty label muted")
      .attr("x", W / 2).attr("y", H / 2 + 4).attr("text-anchor", "middle").text("Nenhum jogador no filtro.");
    const g = svg.selectAll("g.row").data(data, d => d.c).join(enter => {
      const r = enter.append("g").attr("class", "row").style("cursor", "pointer");
      r.append("image").attr("width", 18).attr("height", 18).attr("clip-path", "url(#clip-circle)");
      r.append("text").attr("class", "label name");
      r.append("path");
      r.append("text").attr("class", "label val");
      r.append("rect").attr("class", "hit").attr("fill", "transparent");
      return r;
    }).attr("transform", (d, i) => `translate(0,${m.t + i * row})`);
    const mine = new Set(playerChamps || []);
    g.select("image").attr("href", d => champions[d.c].icon).attr("x", m.l - 24).attr("y", (row - 18) / 2 - 2);
    g.select("text.name").attr("x", m.l - 30).attr("y", row / 2 + 2).attr("text-anchor", "end").attr("dominant-baseline", "middle")
      .attr("class", d => "label name" + (d.c === selected || mine.has(d.c) ? " strong" : "")).text(d => champions[d.c].n);
    g.select("path").attr("fill", d => (d.c === selected ? C.gold : C.neutral))
      .attr("stroke", d => (mine.has(d.c) ? C.text : null)).attr("stroke-width", 1.5)
      .attr("d", d => hbarPath(m.l, x(d.n), (row - bh) / 2 - 2, bh));
    g.select("text.val").attr("x", d => x(d.n) + 6).attr("y", row / 2 + 2).attr("dominant-baseline", "middle").text(d => d.n);
    g.select("rect.hit").attr("width", W).attr("height", row);
    g.on("click", (ev, d) => onSelect(selected === d.c ? null : d.c))
      .on("pointerenter", (ev, d) => showTip(ev, { title: champions[d.c].n, icon: champions[d.c].icon,
        rows: [{ label: "Jogadores no filtro", value: String(d.n) }],
        foot: d.names.slice(0, 6).join(", ") + (d.names.length > 6 ? "…" : "") }))
      .on("pointermove", moveTip).on("pointerleave", hideTip);
  }
  return { render };
}
