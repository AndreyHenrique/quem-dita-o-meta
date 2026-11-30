// História em scrollytelling: cada <section class="scrolly"> tem um gráfico fixo e passos que rolam ao lado.
// O passo que cruza o meio da tela chama update(passo) do gráfico do capítulo. Tudo em D3 v7.
// Os gráficos também são filtros: um clique publica a seleção em store.js, e todos (história e explorador) respondem.
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import { C, showTip, moveTip, hideTip, legend, hbarPath } from "./ui.js";
import { loadData, presenceByPatch, fmtPct, fmtNum, fmtSigned, fmtInt } from "./data.js";
import { shared, publish, toggle, subscribe, REGION_OF_LEAGUE, LEAGUE_OF_REGION } from "./store.js";

const [story, { meta, rows, insights }] = await Promise.all([fetch("data/story.json").then(r => r.json()), loadData()]);

const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const ICON = new Map(meta.champions.map(c => [c.n, c.icon]));
const LEAGUES = ["CBLOL", "LCK", "LPL", "LEC", "LCS", "LCP"];
const ASIA = new Set(["LCK", "LPL"]);
const DIM = "#3a3a3d";
const REGION_NAME = {
  LCK: "LCK · Coreia", LPL: "LPL · China", LEC: "LEC · Europa", LCS: "LCS · Am. do Norte", PCS: "PCS/LCP · Pacífico",
  CIS: "LCL · CEI", VCS: "VCS · Vietnã", TCL: "TCL · Turquia", CBLOL: "CBLOL · Brasil", LJL: "LJL · Japão",
  OCE: "LCO · Oceania", LLA: "LLA · Am. Latina",
};
const POS = ["top", "jng", "mid", "bot", "sup"];
const POS_NAME = { top: "Topo", jng: "Selva", mid: "Meio", bot: "Atirador", sup: "Suporte" };
const leagueColor = g => (g === "CBLOL" ? C.focus : ASIA.has(g) ? C.compare : C.neutral);
const ALL_OPP = "#a8a8b0";       // "contra todos": cinza claro; laranja continua sendo a Ásia
const SAME_PATCH = "#66666a";

// Região destacada no histórico (clicada no gráfico de regiões ou herdada da liga escolhida).
const selectedRegion = () => shared.region ?? REGION_OF_LEAGUE[shared.league] ?? null;
function pickRegion(r) {
  if (selectedRegion() === r) publish({ region: null, league: null });
  else publish({ region: r, league: r === "CBLOL" ? null : LEAGUE_OF_REGION[r] ?? null });
}
const pickLeague = l => { if (l !== "CBLOL") publish({ league: shared.league === l ? null : l, region: null }); };
/** Área de clique que cobre a linha inteira de um gráfico. */
const hitRect = (rows_, x, y, w, h) => rows_.selectAll("rect.hit").data(d => [d]).join(e => e.insert("rect", ":first-child").attr("class", "hit"))
  .attr("x", x).attr("y", y).attr("width", w).attr("height", h).attr("fill", "transparent");

// ------------------------------------------------------------------ números do texto
const H = story.history;
const ranking = H.ranking.map(d => ({ ...d, rate: d.w / d.n }));
const rateOf = r => ranking.find(d => d.region === r).rate;
const cblolYears = H.byYear.CBLOL.filter(d => d.n >= 5).map(d => ({ ...d, rate: d.w / d.n }));
const best = cblolYears.reduce((a, b) => (b.rate > a.rate ? b : a));
const recent = H.vsAsia.filter(d => d.year >= 2025);
const sig = [...story.signature.more, ...story.signature.less];
const aatrox = sig.find(d => d.champ === "Aatrox");
const ex = story.sync.examples;
const ad = insights.h1.adoption.LCK;
const pace = story.pace.by_league;
const h2 = insights.h2.by_league;
const baron = story.objectives.firstbaron.by_league;
const h3 = insights.h3;
const K = {
  asiaGames: H.vsAsia.length, asiaRecent: recent.length,
  intlGames: fmtInt(H.games), lckRate: fmtPct(rateOf("LCK")), lplRate: fmtPct(rateOf("LPL")),
  cblolRate: fmtPct(rateOf("CBLOL")), cblolRank: ranking.findIndex(d => d.region === "CBLOL") + 1, regions: ranking.length,
  bestYear: best.y, bestRate: fmtPct(best.rate),
  sync0: ex[0].champ, sync0r: fmtNum(ex[0].r, 2), sync1: ex[1].champ, sync1r: fmtNum(ex[1].r, 2),
  sync2: ex[2].champ, sync2r: fmtNum(ex[2].r, 2),
  adLater: fmtPct(ad.share_cblol_later), adSame: fmtPct(ad.share_same_patch), adEarlier: fmtPct(ad.share_cblol_earlier),
  pairedShare: fmtPct(insights.h1.lag_similarity.LCK.paired.share_prev_better),
  pairedPAdj: fmtNum(Math.min(1, 5 * insights.h1.lag_similarity.LCK.paired.wilcoxon_p), 2), // Bonferroni: 5 ligas
  syncN: story.sync.nChamps, syncMed: fmtNum(story.sync.medianR, 2),
  aatroxCb: fmtPct(aatrox.cblol), aatroxAs: fmtPct(aatrox.asia),
  kpmCb: fmtNum(pace.CBLOL.kpm, 2), kpmLck: fmtNum(pace.LCK.kpm, 2), kpmLpl: fmtNum(pace.LPL.kpm, 2),
  cbCb: fmtPct(h2.CBLOL.comeback_rate), cbLck: fmtPct(h2.LCK.comeback_rate), cbLpl: fmtPct(h2.LPL.comeback_rate),
  baronCb: fmtPct(baron.CBLOL.rate),
  blueCb: fmtPct(insights.blue.CBLOL.blue_wr, 1), blueAll: fmtPct(insights.blue.ALL.blue_wr, 1), games: fmtInt(insights.blue.ALL.n),
  gdAll: fmtSigned(h3.CBLOL_vs_all.gd15_mean_player), gdAsia: fmtSigned(h3.CBLOL_vs_LCK_LPL.gd15_mean_player),
  dpm: fmtPct(h3.dpm_ratio),
};
document.querySelectorAll("[data-k]").forEach(el => { el.textContent = String(K[el.dataset.k] ?? "–"); });

// ------------------------------------------------------------------ utilidades
function frame(sec) {
  const chartEl = sec.querySelector(".g-chart");
  const svg = d3.select(chartEl).append("svg");
  return {
    svg,
    titleEl: sec.querySelector(".g-title"), kickerEl: sec.querySelector(".g-kicker"), legendEl: sec.querySelector(".g-legend"),
    hint(text) { sec.querySelector(".g-hint").textContent = text; },
    size() {
      const r = chartEl.getBoundingClientRect();
      const W = Math.max(300, Math.round(r.width)), Hh = Math.max(260, Math.round(r.height));
      svg.attr("width", W).attr("height", Hh);
      return { W, H: Hh };
    },
  };
}
const trans = (svg, animate) => svg.transition().duration(animate && !reduceMotion ? 750 : 0).ease(d3.easeCubicInOut);
const layer = (svg, name) => svg.selectAll(`g.layer-${name}`).data([0]).join("g").attr("class", `layer layer-${name}`);
function fade(sel, on, t) {
  sel.attr("pointer-events", on ? null : "none").transition(t).attr("opacity", on ? 1 : 0);
}
function setTitle(f, text, icon, kicker) {
  f.titleEl.replaceChildren();
  if (icon) { const im = document.createElement("img"); im.src = icon; im.alt = ""; f.titleEl.append(im); }
  f.titleEl.append(document.createTextNode(text));
  if (kicker != null) f.kickerEl.textContent = kicker;
}
const tipOn = (sel, fn) => sel.on("pointerenter", (ev, d) => showTip(ev, { foot: "Clique para filtrar.", ...fn(d) }))
  .on("pointermove", moveTip).on("pointerleave", hideTip);

// ------------------------------------------------------------------ Prólogo: um quadrado por jogo
function prologo(f) {
  const games = H.vsAsia.map((d, i) => ({ ...d, i }));
  const years = d3.range(H.years[0], H.years[1] + 1);
  const byYear = d3.group(games, d => d.year);
  games.forEach(d => { d.k = byYear.get(d.year).indexOf(d); });
  const maxK = d3.max(years, y => (byYear.get(y) || []).length);
  const big = { p1: [String(games.length), "jogos"], p2: ["1", "vitória"], p3: [`0 de ${recent.length}`, "em 2025–2026"] };

  return (step, animate) => {
    const { W, H: Hh } = f.size();
    const t = trans(f.svg, animate);
    const m = { t: 96, r: 8, b: 30, l: 8 };
    const x = d3.scaleBand(years, [m.l, W - m.r]).paddingInner(0.22);
    const cell = Math.min(x.bandwidth(), (Hh - m.t - m.b) / maxK);
    const s = Math.max(6, cell * 0.8), y0 = Hh - m.b;
    const top = y => y0 - (byYear.get(y) || []).length * cell;

    const picked = shared.year;
    const band = layer(f.svg, "band");
    band.selectAll("rect").data(picked ? [picked] : []).join("rect").attr("x", y => x(y) - 3).attr("width", x.bandwidth() + 6)
      .attr("y", m.t - 14).attr("height", Hh - m.t - m.b + 40).attr("rx", 6).attr("fill", C.text).attr("fill-opacity", 0.06)
      .attr("stroke", C.text).attr("stroke-opacity", 0.45);
    const ax = layer(f.svg, "axis");
    ax.selectAll("text").data(years).join("text").attr("class", "label muted").attr("text-anchor", "middle")
      .style("cursor", "pointer").on("click", (ev, y) => toggle("year", y)).classed("strong", y => y === picked)
      .attr("x", y => x(y) + x.bandwidth() / 2).attr("y", y0 + 20).text(y => (W < 600 ? "'" + String(y).slice(2) : y));
    ax.selectAll("line").data([0]).join("line").attr("x1", m.l).attr("x2", W - m.r).attr("y1", y0 + 3).attr("y2", y0 + 3).attr("stroke", C.lineStrong);

    const fill = d => (step === "p1" ? C.neutral : d.win ? C.gold : step === "p3" && d.year >= 2025 ? C.neutral : DIM);
    const g = layer(f.svg, "units");
    const r = g.selectAll("rect").data(games, d => d.i).join(e => e.append("rect").attr("rx", 3).attr("fill", C.neutral))
      .attr("x", d => x(d.year) + (x.bandwidth() - s) / 2).attr("y", d => y0 - (d.k + 1) * cell + (cell - s) / 2)
      .attr("width", s).attr("height", s);
    tipOn(r, d => ({ title: `${d.team} × ${d.opp}`, rows: [
      { label: "Torneio", value: `${d.event} ${d.year}` }, { label: "Adversário", value: d.oppRegion },
      { label: "Resultado", value: d.win ? "vitória" : "derrota" }] }));
    r.style("cursor", "pointer").on("click", (ev, d) => toggle("year", d.year));
    r.transition(t).attr("fill", fill).attr("opacity", d => (picked && d.year !== picked ? 0.28 : 1));

    const a = layer(f.svg, "ann");
    const inYear = picked ? byYear.get(picked) || [] : [];
    const head = picked ? [`${d3.sum(inYear, d => d.win)} de ${inYear.length}`, `vitórias contra LCK e LPL em ${picked}`] : big[step];
    a.selectAll("text.big-ann").data([head]).join("text").attr("class", "big-ann").attr("x", m.l).attr("y", 46).text(d => d[0]);
    a.selectAll("text.big-sub").data([head]).join("text").attr("class", "label big-sub").attr("x", m.l).attr("y", 70).text(d => d[1]);
    const win = games.find(d => d.win);
    const winData = step === "p2" && win ? [win] : [];
    const wx = win ? x(win.year) + x.bandwidth() / 2 : 0;
    a.selectAll("path.win").data(winData).join("path").attr("class", "ann-line win")
      .attr("d", `M${wx},${top(win.year) - 4}V${top(win.year) - 26}`);
    a.selectAll("text.win").data(winData).join("text").attr("class", "ann win")
      .attr("x", wx).attr("y", top(win.year) - 32).attr("text-anchor", wx > W / 2 ? "end" : "start")
      .text(d => `${d.team} × ${d.opp} · ${d.event} ${d.year}`);
    const rec = step === "p3" ? [0] : [];
    const x1 = x(2025), x2 = x(H.years[1]) + x.bandwidth(), yb = Math.min(top(2025), top(H.years[1])) - 10;
    a.selectAll("path.rec").data(rec).join("path").attr("class", "ann-line rec").attr("d", `M${x1},${yb + 6}V${yb}H${x2}V${yb + 6}`);
    a.selectAll("text.rec").data(W >= 520 ? rec : []).join("text").attr("class", "ann rec").attr("x", x2).attr("y", yb - 12).attr("text-anchor", "end")
      .text(`0 vitórias em ${recent.length} jogos (2025–2026)`);

    legend(f.legendEl, step === "p1" ? [{ type: "sw", color: C.neutral, label: "jogo contra time da LCK ou LPL" }]
      : [{ type: "sw", color: C.gold, label: "vitória" }, ...(step === "p3" ? [{ type: "sw", color: C.neutral, label: "derrota em 2025–2026" }] : []),
        { type: "sw", color: DIM, label: step === "p3" ? "derrota até 2024" : "derrota" }]);
    f.hint("Clique em um quadrado ou em um ano para destacá-lo; o gráfico por ano responde junto.");
  };
}

// ------------------------------------------------------------------ Capítulo 1: ranking de regiões e série anual
function regioes(f) {
  const years = d3.range(H.years[0], H.years[1] + 1);
  const BASE = [
    { k: "LCK", color: C.compare, dash: null }, { k: "LPL", color: C.compare, dash: "6 4" }, { k: "CBLOL", color: C.focus, dash: null },
  ];
  const pointsOf = k => H.byYear[k].map(d => ({ y: d.y, w: d.w, n: d.n, rate: d.w / d.n }));
  const shortName = k => (k === "PCS" ? "PCS/LCP" : k);

  return (step, animate) => {
    const { W, H: Hh } = f.size();
    const t = trans(f.svg, animate);
    const isBars = step !== "r3";
    const bars = layer(f.svg, "bars"), lines = layer(f.svg, "lines");
    fade(bars, isBars, t); fade(lines, !isBars, t);
    const sel = selectedRegion();

    // Barras: taxa de vitória contra outras regiões, 2014-2026
    const mb = { t: 6, r: 44, b: 26, l: W < 560 ? 112 : 140 };
    const y = d3.scaleBand(ranking.map(d => d.region), [mb.t, Hh - mb.b]).padding(0.3);
    const x = d3.scaleLinear([0, d3.max(ranking, d => d.rate) * 1.04], [mb.l, W - mb.r]);
    const hot = d => d.region === sel || (step === "r1" ? ASIA.has(d.region) : ASIA.has(d.region) || d.region === "CBLOL");
    const fill = d => (d.region === "CBLOL" && step !== "r1" ? C.focus : ASIA.has(d.region) ? C.compare : C.neutral);
    const row = bars.selectAll("g.row").data(ranking, d => d.region).join(e => {
      const g = e.append("g").attr("class", "row");
      g.append("path"); g.append("text").attr("class", "label name"); g.append("text").attr("class", "label val");
      return g;
    }).attr("transform", d => `translate(0,${y(d.region)})`).style("cursor", "pointer").on("click", (ev, d) => pickRegion(d.region));
    hitRect(row, 0, -2, W, y.bandwidth() + 4);
    row.select("path").attr("d", d => hbarPath(x(0), x(d.rate), 0, y.bandwidth()))
      .attr("stroke", d => (d.region === sel ? C.text : null)).attr("stroke-width", 2)
      .transition(t).attr("fill", fill).attr("opacity", d => (hot(d) ? 1 : 0.35));
    row.select("text.name").attr("x", mb.l - 10).attr("y", y.bandwidth() / 2).attr("text-anchor", "end").attr("dominant-baseline", "middle")
      .classed("strong", d => d.region === "CBLOL" || d.region === sel).text(d => (W < 560 ? shortName(d.region) : REGION_NAME[d.region] || d.region))
      .transition(t).attr("opacity", d => (hot(d) ? 1 : 0.55));
    row.select("text.val").attr("x", d => x(d.rate) + 6).attr("y", y.bandwidth() / 2).attr("dominant-baseline", "middle")
      .text(d => fmtPct(d.rate)).transition(t).attr("opacity", d => (hot(d) ? 1 : 0.55));
    tipOn(row, d => ({ title: REGION_NAME[d.region] || d.region, rows: [
      { label: "Vitórias", value: `${fmtInt(d.w)} de ${fmtInt(d.n)}` }, { label: "Taxa", value: fmtPct(d.rate, 1) }] }));
    bars.selectAll("line.ref").data([0.5]).join("line").attr("class", "ref-line ref").attr("stroke-dasharray", "3 3").attr("pointer-events", "none")
      .attr("x1", x(0.5)).attr("x2", x(0.5)).attr("y1", mb.t).attr("y2", Hh - mb.b + 4);
    bars.selectAll("text.ref").data([0.5]).join("text").attr("class", "label muted ref").attr("text-anchor", "middle")
      .attr("x", x(0.5)).attr("y", Hh - mb.b + 18).text("50%");

    // Linhas: taxa de vitória por ano. A região escolhida entra em branco ou ganha destaque.
    const extra = sel && H.byYear[sel] && !BASE.some(s => s.k === sel) ? [{ k: sel, color: C.text, dash: null }] : [];
    const series = [...BASE, ...extra].map(s => ({ ...s, pts: pointsOf(s.k) }));
    const ml = { t: 14, r: W < 560 ? 64 : 78, b: 28, l: 44 };
    const xl = d3.scaleLinear(d3.extent(years), [ml.l, W - ml.r]);
    const yl = d3.scaleLinear([0, 1], [Hh - ml.b, ml.t]);
    lines.selectAll("rect.yearband").data(shared.year ? [shared.year] : []).join(e => e.insert("rect", ":first-child").attr("class", "yearband"))
      .attr("x", d => xl(d) - 9).attr("width", 18).attr("y", ml.t).attr("height", Hh - ml.t - ml.b).attr("rx", 5)
      .attr("fill", C.text).attr("fill-opacity", 0.09);
    lines.selectAll("g.gy").data([0]).join("g").attr("class", "gy axis grid-lines").attr("transform", `translate(${ml.l},0)`)
      .call(d3.axisLeft(yl).tickValues([0, 0.25, 0.5, 0.75, 1]).tickFormat(d3.format(".0%")).tickSize(-(W - ml.l - ml.r)))
      .call(g => g.select(".domain").remove());
    lines.selectAll("g.gx").data([0]).join("g").attr("class", "gx axis").attr("transform", `translate(0,${Hh - ml.b})`)
      .call(d3.axisBottom(xl).tickValues(years.filter(v => W < 600 ? v % 3 === 2 : v % 2 === 0)).tickFormat(d3.format("d")));
    lines.selectAll("line.half").data([0.5]).join("line").attr("class", "ref-line half").attr("stroke-dasharray", "3 3")
      .attr("x1", ml.l).attr("x2", W - ml.r).attr("y1", yl(0.5)).attr("y2", yl(0.5));
    const lineGen = d3.line().x(d => xl(d.y)).y(d => yl(d.rate));
    const dim = d => (sel && series.some(s => s.k === sel) && d.k !== sel && d.k !== "CBLOL" ? 0.35 : 1);
    const sg = lines.selectAll("g.series").data(series, d => d.k).join(e => {
      const g = e.append("g").attr("class", "series"); g.append("path"); g.append("text").attr("class", "label strong end"); return g;
    }).attr("opacity", dim);
    sg.select("path").attr("fill", "none").attr("stroke", d => d.color).attr("stroke-width", d => (d.k === sel ? 3.5 : d.k === "CBLOL" ? 2.5 : 2))
      .attr("stroke-dasharray", d => d.dash).attr("d", d => lineGen(d.pts));
    // Rótulos no fim das linhas, afastados para não se sobreporem.
    const ends = series.map(s => ({ k: s.k, y: yl(s.pts[s.pts.length - 1].rate), x: xl(s.pts[s.pts.length - 1].y) })).sort((a, b) => a.y - b.y);
    ends.forEach((d, i) => { if (i && d.y - ends[i - 1].y < 14) d.y = ends[i - 1].y + 14; });
    const endOf = new Map(ends.map(d => [d.k, d]));
    sg.select("text.end").attr("x", d => endOf.get(d.k).x + 8).attr("y", d => endOf.get(d.k).y).attr("dominant-baseline", "middle")
      .attr("fill", C.text).text(d => shortName(d.k));
    const dots = sg.selectAll("circle").data(d => d.pts.map(p => ({ ...p, k: d.k, color: d.color }))).join("circle")
      .attr("cx", d => xl(d.y)).attr("cy", d => yl(d.rate)).attr("r", d => (d.y === shared.year ? 6 : d.k === "CBLOL" ? 4.5 : 3.5))
      .attr("fill", d => d.color).attr("stroke", "var(--bg)").attr("stroke-width", 2)
      .style("cursor", "pointer").on("click", (ev, d) => toggle("year", d.y));
    tipOn(dots, d => ({ title: `${shortName(d.k)} · ${d.y}`, rows: [{ label: "Vitórias", value: `${d.w} de ${d.n}` }, { label: "Taxa", value: fmtPct(d.rate) }] }));
    // A anotação some quando uma região extra é escolhida, para não ficar sobre a linha dela.
    const bx = xl(best.y), by = yl(best.rate);
    lines.selectAll("path.best").data(extra.length ? [] : [0]).join("path").attr("class", "ann-line best").attr("d", `M${bx},${by + 8}V${by + 30}`);
    lines.selectAll("text.best").data(extra.length ? [] : [0]).join("text").attr("class", "ann best").attr("x", bx).attr("y", by + 46)
      .attr("text-anchor", "middle").text(`melhor ano do CBLOL: ${fmtPct(best.rate)} em ${best.y}`);

    if (isBars) {
      setTitle(f, "Taxa de vitória contra outras regiões", null, `Torneios internacionais, ${H.years[0]}–${H.years[1]} · ${fmtInt(H.games)} jogos`);
      legend(f.legendEl, step === "r1" ? [{ type: "sw", color: C.compare, label: "LCK e LPL" }, { type: "sw", color: C.neutral, label: "demais regiões" }]
        : [{ type: "sw", color: C.focus, label: "CBLOL" }, { type: "sw", color: C.compare, label: "LCK e LPL" }, { type: "sw", color: C.neutral, label: "demais regiões" }]);
      f.hint("Clique em uma região para destacá-la aqui, no gráfico por ano e, se for uma das ligas, no explorador.");
    } else {
      setTitle(f, "Taxa de vitória internacional, ano a ano", null, "Jogos contra outras regiões; linha tracejada = 50%");
      legend(f.legendEl, [{ type: "ln", color: C.focus, label: "CBLOL" }, { type: "ln", color: C.compare, label: "LCK" }, { type: "dash", color: C.compare, label: "LPL" },
        ...extra.map(s => ({ type: "ln", color: C.text, label: `${shortName(s.k)} (escolhida)` }))]);
      f.hint("Clique em um ponto para destacar o ano. Escolha outra região no gráfico de barras acima ou em outro capítulo.");
    }
  };
}

// ------------------------------------------------------------------ Capítulo 2: sincronia, adoção e sotaque
function metaChart(f) {
  const P = story.sync.patches;
  const keep = P.map((_, i) => i).filter(i => ex.some(e => e.cblol[i] != null || e.lck[i] != null));
  const pts = keep.map(i => P[i]);
  const adopt = ["LCK", "LPL", "LEC", "LCS", "LCP"].map(l => ({ league: l, ...insights.h1.adoption[l] }));
  // A cor segue a identidade: azul = o CBLOL adotou primeiro; laranja = a outra liga.
  const SEG = [
    { k: "share_cblol_earlier", label: "CBLOL primeiro", color: C.focus },
    { k: "share_same_patch", label: "mesmo patch", color: SAME_PATCH },
    { k: "share_cblol_later", label: "a outra liga primeiro", color: C.compare },
  ];
  const NP = meta.patches.length;
  // Presença por patch de um campeão: os três exemplos vêm do pipeline; os demais são calculados aqui.
  function presence(name, other) {
    const found = ex.find(e => e.champ === name);
    if (found && (other === "LCK" || other === "LPL")) return { champ: name, cblol: found.cblol, other: found[other.toLowerCase()] };
    const c = meta.champByName.get(name);
    const of = L => presenceByPatch(rows, meta.groupIndex[L], c, { side: "all", team: "" }, NP, 8).map(d => d.v);
    return { champ: name, cblol: of("CBLOL"), other: of(other) };
  }
  function correlation(a, b) {
    const pairs = a.map((v, i) => [v, b[i]]).filter(([u, v]) => u != null && v != null);
    if (pairs.length < 8) return null;
    const mx = d3.mean(pairs, d => d[0]), my = d3.mean(pairs, d => d[1]);
    const num = d3.sum(pairs, ([u, v]) => (u - mx) * (v - my));
    const den = Math.sqrt(d3.sum(pairs, ([u]) => (u - mx) ** 2) * d3.sum(pairs, ([, v]) => (v - my) ** 2));
    return den ? num / den : null;
  }
  const dumb = sig.slice().sort((a, b) => (b.cblol - b.asia) - (a.cblol - a.asia));

  return (step, animate) => {
    const { W, H: Hh } = f.size();
    const t = trans(f.svg, animate);
    const mode = step === "s3" ? "stack" : step === "s4" ? "dumb" : "lines";
    const L = layer(f.svg, "lines"), S = layer(f.svg, "stack"), D = layer(f.svg, "dumb");
    fade(L, mode === "lines", t); fade(S, mode === "stack", t); fade(D, mode === "dumb", t);

    // Linhas de presença por patch: CBLOL x liga comparada, para o campeão escolhido ou o do passo
    const other = shared.league && shared.league !== "CBLOL" ? shared.league : "LCK";
    const e = presence(shared.champ ?? ex[step === "s2" ? 1 : 0].champ, other);
    const ml = { t: 12, r: 16, b: 40, l: 44 };
    const x = d3.scalePoint(pts, [ml.l, W - ml.r]);
    const y = d3.scaleLinear([0, 1], [Hh - ml.b, ml.t]);
    const every = Math.max(1, Math.ceil(pts.length / Math.max(4, Math.floor((W - 80) / 64))));
    L.selectAll("g.gy").data([0]).join("g").attr("class", "gy axis grid-lines").attr("transform", `translate(${ml.l},0)`)
      .call(d3.axisLeft(y).tickValues([0, 0.25, 0.5, 0.75, 1]).tickFormat(d3.format(".0%")).tickSize(-(W - ml.l - ml.r)))
      .call(g => g.select(".domain").remove());
    L.selectAll("g.gx").data([0]).join("g").attr("class", "gx axis").attr("transform", `translate(0,${Hh - ml.b})`)
      .call(d3.axisBottom(x).tickValues(pts.filter((_, i) => i % every === 0)));
    const split = pts.findIndex(p => p.startsWith("16."));
    if (split > 0) {
      const sx = (x(pts[split - 1]) + x(pts[split])) / 2;
      L.selectAll("line.year").data([0]).join("line").attr("class", "ref-line year").attr("stroke-dasharray", "2 4")
        .attr("x1", sx).attr("x2", sx).attr("y1", ml.t).attr("y2", Hh - ml.b);
      L.selectAll("text.year").data(["2025", "2026"]).join("text").attr("class", "label muted year")
        .attr("x", (d, i) => (i ? sx + 8 : sx - 8)).attr("y", Hh - ml.b + 32).attr("text-anchor", (d, i) => (i ? "start" : "end")).text(d => d);
    }
    const vals = { CBLOL: keep.map(i => e.cblol[i]), [other]: keep.map(i => e.other[i]) };
    const line = d3.line().defined(v => v != null).x((v, i) => x(pts[i])).y(v => y(v)).curve(d3.curveMonotoneX);
    const lineData = [{ k: "other", color: C.compare, v: vals[other] }, { k: "CBLOL", color: C.focus, v: vals.CBLOL }];
    L.selectAll("path.ln").data(lineData, d => d.k).join("path").attr("class", "ln").attr("fill", "none")
      .attr("stroke", d => d.color).attr("stroke-width", d => (d.k === "CBLOL" ? 2.5 : 2))
      .transition(t).attr("d", d => line(d.v));
    const hover = L.selectAll("rect.hover").data([0]).join("rect").attr("class", "hover").attr("fill", "transparent")
      .attr("x", ml.l).attr("y", ml.t).attr("width", W - ml.l - ml.r).attr("height", Hh - ml.t - ml.b);
    const guide = L.selectAll("line.guide").data([0]).join("line").attr("class", "guide").attr("stroke", C.lineStrong)
      .attr("y1", ml.t).attr("y2", Hh - ml.b).attr("opacity", 0);
    hover.on("pointermove", ev => {
      const [mx] = d3.pointer(ev);
      const i = d3.minIndex(pts, p => Math.abs(x(p) - mx));
      guide.attr("x1", x(pts[i])).attr("x2", x(pts[i])).attr("opacity", 1);
      showTip(ev, { title: `${e.champ} · patch ${pts[i]}`, icon: ICON.get(e.champ), rows: [
        { label: "CBLOL", color: C.focus, value: fmtPct(vals.CBLOL[i]) }, { label: other, color: C.compare, value: fmtPct(vals[other][i]) }] });
    }).on("pointerleave", () => { guide.attr("opacity", 0); hideTip(); });

    // Barras empilhadas: quando o CBLOL adota cada campeão em relação a cada liga
    const ms = { t: 8, r: 12, b: 26, l: 56 };
    const ys = d3.scaleBand(adopt.map(d => d.league), [ms.t, Hh - ms.b]).padding(0.38);
    const xs = d3.scaleLinear([0, 1], [ms.l, W - ms.r]);
    const srow = S.selectAll("g.row").data(adopt, d => d.league).join("g").attr("class", "row")
      .attr("transform", d => `translate(0,${ys(d.league)})`).style("cursor", "pointer").on("click", (ev, d) => pickLeague(d.league));
    hitRect(srow, 0, -4, W, ys.bandwidth() + 8);
    srow.selectAll("text.name").data(d => [d]).join("text")
      .attr("class", d => "label name" + ((shared.league ? shared.league === d.league : ASIA.has(d.league)) ? " strong" : ""))
      .attr("x", ms.l - 10).attr("y", ys.bandwidth() / 2).attr("text-anchor", "end").attr("dominant-baseline", "middle").text(d => d.league);
    const segs = srow.selectAll("g.seg").data(d => {
      let acc = 0;
      return SEG.map(s => { const v = d[s.k] || 0; const o = { ...s, v, x0: acc, x1: acc + v, d }; acc += v; return o; });
    }).join(en => { const g = en.append("g").attr("class", "seg"); g.append("rect"); g.append("text"); return g; });
    segs.select("rect").attr("x", s => xs(s.x0) + (s.x0 > 0 ? 1 : 0))
      .attr("width", s => Math.max(0, xs(s.x1) - xs(s.x0) - (s.x0 > 0 ? 1 : 0) - (s.x1 < 0.999 ? 1 : 0)))
      .attr("height", ys.bandwidth()).attr("rx", 3).attr("fill", s => s.color);
    segs.select("text").attr("x", s => (xs(s.x0) + xs(s.x1)) / 2).attr("y", ys.bandwidth() / 2).attr("text-anchor", "middle")
      .attr("dominant-baseline", "middle").attr("fill", "#fff").attr("font-size", 13).attr("font-weight", 600)
      .text(s => (xs(s.x1) - xs(s.x0) > 38 ? fmtPct(s.v) : ""));
    tipOn(segs, s => ({ title: `CBLOL × ${s.d.league}`, rows: [
      ...SEG.map(k => ({ label: k.label, color: k.color, value: fmtPct(s.d[k.k]) })),
      { label: "Campeões comparados", value: String(s.d.champions) }, { label: "Wilcoxon p", value: fmtNum(s.d.wilcoxon_p, 2) }] }));
    srow.selectAll("rect.sel").data(d => (shared.league === d.league ? [d] : [])).join("rect").attr("class", "sel")
      .attr("x", ms.l - 3).attr("width", W - ms.l - ms.r + 6).attr("y", -3).attr("height", ys.bandwidth() + 6).attr("rx", 5)
      .attr("fill", "none").attr("stroke", C.text).attr("stroke-width", 1.5).attr("pointer-events", "none");
    S.selectAll("g.ax").data([0]).join("g").attr("class", "ax axis").attr("transform", `translate(0,${Hh - ms.b})`)
      .call(d3.axisBottom(xs).ticks(5).tickFormat(d3.format(".0%")));

    // Halteres: % das partidas com o campeão, CBLOL x LCK+LPL
    const md = { t: 8, r: 50, b: 26, l: W < 560 ? 110 : 132 };
    const yd = d3.scaleBand(dumb.map(d => d.champ), [md.t, Hh - md.b]).padding(0.2);
    const xd = d3.scaleLinear([0, d3.max(dumb, d => Math.max(d.cblol, d.asia)) * 1.02], [md.l, W - md.r]);
    D.selectAll("g.gx").data([0]).join("g").attr("class", "gx axis grid-lines").attr("transform", `translate(0,${Hh - md.b})`)
      .call(d3.axisBottom(xd).ticks(5).tickFormat(d3.format(".0%")).tickSize(-(Hh - md.t - md.b)))
      .call(g => g.select(".domain").remove());
    const drow = D.selectAll("g.row").data(dumb, d => d.champ).join(en => {
      const g = en.append("g").attr("class", "row");
      g.append("image"); g.append("text").attr("class", "label name"); g.append("line");
      g.append("circle").attr("class", "as"); g.append("circle").attr("class", "cb"); g.append("text").attr("class", "label val");
      return g;
    }).attr("transform", d => `translate(0,${yd(d.champ) + yd.bandwidth() / 2})`)
      .style("cursor", "pointer").on("click", (ev, d) => toggle("champ", d.champ))
      .attr("opacity", d => (shared.champ && dumb.some(x => x.champ === shared.champ) && d.champ !== shared.champ ? 0.35 : 1));
    hitRect(drow, 0, -yd.step() / 2, W, yd.step())
      .attr("fill", d => (d.champ === shared.champ ? "rgba(240,230,210,.09)" : "transparent"));
    const isz = Math.min(22, yd.bandwidth());
    drow.select("image").attr("href", d => ICON.get(d.champ) || null).attr("x", md.l - isz - 8).attr("y", -isz / 2)
      .attr("width", isz).attr("height", isz).style("clip-path", "circle(50%)");
    drow.select("text.name").attr("x", md.l - isz - 16).attr("text-anchor", "end").attr("dominant-baseline", "middle")
      .classed("strong", d => d.champ === shared.champ || (!shared.champ && d.cblol > d.asia)).text(d => d.champ);
    drow.select("line").attr("x1", d => xd(d.asia)).attr("x2", d => xd(d.cblol)).attr("stroke", C.lineStrong).attr("stroke-width", 2);
    drow.select("circle.as").attr("cx", d => xd(d.asia)).attr("r", 6).attr("fill", C.compare).attr("stroke", "var(--bg)").attr("stroke-width", 2);
    drow.select("circle.cb").attr("cx", d => xd(d.cblol)).attr("r", 6).attr("fill", C.focus).attr("stroke", "var(--bg)").attr("stroke-width", 2);
    drow.select("text.val").attr("x", d => xd(Math.max(d.cblol, d.asia)) + 12).attr("dominant-baseline", "middle")
      .text(d => (d.cblol > d.asia ? `${fmtNum(d.cblol / d.asia, 1)}×` : `−${fmtPct(1 - d.cblol / d.asia)}`));
    tipOn(drow, d => ({ title: d.champ, icon: ICON.get(d.champ), rows: [
      { label: "CBLOL", color: C.focus, value: fmtPct(d.cblol, 1) }, { label: "LCK + LPL", color: C.compare, value: fmtPct(d.asia, 1) }],
      foot: "% das partidas em que o campeão foi escolhido" }));
    const sep = (yd(story.signature.more[story.signature.more.length - 1].champ) + yd.bandwidth() + yd(story.signature.less[story.signature.less.length - 1].champ)) / 2;
    D.selectAll("line.sep").data([0]).join("line").attr("class", "sep").attr("stroke", C.line).attr("stroke-dasharray", "2 4")
      .attr("x1", 8).attr("x2", W - md.r).attr("y1", sep).attr("y2", sep);

    if (mode === "lines") {
      const r = correlation(vals.CBLOL, vals[other]);
      setTitle(f, `${e.champ}: presença no draft por patch`, ICON.get(e.champ),
        `Pick + ban, em % das partidas · média móvel de 3 patches${r == null ? "" : ` · correlação CBLOL × ${other}: ${fmtNum(r, 2)}`}`);
      legend(f.legendEl, [{ type: "ln", color: C.focus, label: "CBLOL" }, { type: "ln", color: C.compare, label: other }]);
      // Botões dos três exemplos citados no texto.
      for (const x_ of ex) {
        const b = document.createElement("button");
        b.type = "button"; b.className = "mini" + (x_.champ === e.champ ? " on" : ""); b.textContent = x_.champ;
        b.setAttribute("aria-pressed", String(shared.champ === x_.champ));
        b.addEventListener("click", () => toggle("champ", x_.champ));
        f.legendEl.append(b);
      }
      f.hint("Troque o campeão nos botões, no gráfico do sotaque ou no explorador; a liga comparada também muda aqui.");
    } else if (mode === "stack") {
      setTitle(f, "Quando o CBLOL adota um campeão", null, "Campeões que passaram de 30% de presença · só patches que as duas ligas jogaram");
      legend(f.legendEl, SEG.map(s => ({ type: "sw", color: s.color, label: s.label })));
      f.hint("Clique em uma liga para compará-la em todos os gráficos.");
    } else {
      setTitle(f, "O sotaque brasileiro", null, "% das partidas em que o campeão foi escolhido · ligas domésticas, 2025–2026");
      legend(f.legendEl, [{ type: "dot", color: C.focus, label: "CBLOL" }, { type: "dot", color: C.compare, label: "LCK + LPL" }]);
      f.hint("Clique em um campeão para filtrar o explorador e o gráfico de presença por ele.");
    }
  };
}

// ------------------------------------------------------------------ Capítulo 3: um ponto com IC por liga
function caos(f) {
  const ci = (v, lo, hi) => ({ v, lo, hi });
  const M = {
    c1: { title: "Abates por minuto (os dois times somados)", fmt: v => fmtNum(v, 2), tick: v => fmtNum(v, 2),
      get: g => ci(pace[g].kpm, ...pace[g].kpm_ci) },
    c2: { title: "Viradas: vitória de quem estava 1.500 de ouro atrás aos 15 min", fmt: v => fmtPct(v), tick: d3.format(".0%"),
      get: g => ci(h2[g].comeback_rate, ...h2[g].comeback_ci) },
    c3: { title: "Vitória de quem mata o primeiro Barão", fmt: v => fmtPct(v), tick: d3.format(".0%"),
      get: g => ci(baron[g].rate, ...baron[g].ci) },
    c4: { title: "Vitória do lado azul", fmt: v => fmtPct(v, 1), tick: d3.format(".0%"), ref: 0.5,
      get: g => ci(insights.blue[g].blue_wr, ...insights.blue[g].ci) },
  };
  return (step, animate) => {
    const { W, H: Hh } = f.size();
    const t = trans(f.svg, animate);
    const mt = M[step];
    const data = LEAGUES.map(g => ({ g, ...mt.get(g) }));
    const m = { t: 10, r: W < 500 ? 44 : 30, b: 32, l: 64 };
    let lo = d3.min(data, d => d.lo), hi = d3.max(data, d => d.hi);
    if (mt.ref != null) { lo = Math.min(lo, mt.ref); hi = Math.max(hi, mt.ref); }
    const pad = (hi - lo) * 0.08;
    const x = d3.scaleLinear([lo - pad, hi + pad], [m.l, W - m.r]);
    const y = d3.scaleBand(LEAGUES, [m.t, Hh - m.b]).padding(0.4);
    const g = layer(f.svg, "dots");
    g.selectAll("g.gx").data([0]).join("g").attr("class", "gx axis grid-lines").attr("transform", `translate(0,${Hh - m.b})`)
      .transition(t).call(d3.axisBottom(x).ticks(5).tickFormat(mt.tick).tickSize(-(Hh - m.t - m.b)))
      .on("end", function () { d3.select(this).select(".domain").remove(); });
    g.selectAll("line.ref").data(mt.ref != null ? [mt.ref] : []).join("line").attr("class", "ref-line ref").attr("stroke-dasharray", "3 3")
      .attr("y1", m.t).attr("y2", Hh - m.b).attr("x1", d => x(d)).attr("x2", d => x(d));
    const row = g.selectAll("g.row").data(data, d => d.g).join(e => {
      const r = e.append("g").attr("class", "row");
      r.append("text").attr("class", "label name"); r.append("line"); r.append("circle"); r.append("text").attr("class", "label val");
      return r;
    }).attr("transform", d => `translate(0,${y(d.g) + y.bandwidth() / 2})`)
      .style("cursor", d => (d.g === "CBLOL" ? null : "pointer")).on("click", (ev, d) => pickLeague(d.g));
    hitRect(row, 0, -y.step() / 2, W, y.step()).attr("fill", d => (d.g === shared.league ? "rgba(240,230,210,.09)" : "transparent"));
    row.select("text.name").attr("x", m.l - 12).attr("text-anchor", "end").attr("dominant-baseline", "middle")
      .classed("strong", d => d.g === "CBLOL" || d.g === shared.league).text(d => d.g);
    row.select("line").attr("stroke", d => leagueColor(d.g)).attr("stroke-width", 2).attr("stroke-linecap", "round")
      .transition(t).attr("x1", d => x(d.lo)).attr("x2", d => x(d.hi));
    row.select("circle").attr("r", d => (d.g === "CBLOL" ? 8 : 6.5)).attr("fill", d => leagueColor(d.g))
      .attr("stroke", d => (d.g === shared.league ? C.text : "var(--bg)")).attr("stroke-width", d => (d.g === shared.league ? 3 : 2))
      .transition(t).attr("cx", d => x(d.v));
    row.select("text.val").attr("dominant-baseline", "middle").classed("strong", d => d.g === "CBLOL" || d.g === shared.league)
      .text(d => mt.fmt(d.v)).transition(t).attr("x", d => x(d.hi) + 10);
    tipOn(row, d => ({ title: d.g, rows: [{ label: "Valor", value: mt.fmt(d.v) }, { label: "IC de 95%", value: `${mt.fmt(d.lo)} a ${mt.fmt(d.hi)}` }] }));
    setTitle(f, mt.title);
    legend(f.legendEl, [{ type: "dot", color: C.focus, label: "CBLOL" }, { type: "dot", color: C.compare, label: "LCK e LPL" },
      { type: "dot", color: C.neutral, label: "LEC, LCS e LCP" }]);
    f.hint("Clique em uma liga para compará-la com o CBLOL em todos os gráficos.");
  };
}

// ------------------------------------------------------------------ Capítulo 4: diferença de ouro aos 15 min por posição
function cedo(f) {
  const all = new Map(h3.CBLOL_vs_all.by_position.map(d => [d.position, d]));
  const asia = new Map(h3.CBLOL_vs_LCK_LPL.by_position.map(d => [d.position, d]));
  const SER = [
    { k: "all", color: ALL_OPP, label: `contra todos (${h3.CBLOL_vs_all.games} jogos)`, get: p => all.get(p)?.gd15 },
    { k: "asia", color: C.compare, label: `contra LCK e LPL (${h3.CBLOL_vs_LCK_LPL.games} jogos)`, get: p => asia.get(p)?.gd15 },
  ];
  return (step, animate) => {
    const { W, H: Hh } = f.size();
    const t = trans(f.svg, animate);
    const on = s => s.k === "all" || step !== "e1";
    const m = { t: 70, r: 24, b: 30, l: 84 };
    const minV = d3.min(POS, p => Math.min(SER[0].get(p) ?? 0, SER[1].get(p) ?? 0));
    const x = d3.scaleLinear([Math.min(-200, minV * 1.15), 120], [m.l, W - m.r]).nice();
    const y = d3.scaleBand(POS, [m.t, Hh - m.b]).padding(0.28);
    const yi = d3.scaleBand(SER.map(s => s.k), [0, y.bandwidth()]).padding(0.12);
    const g = layer(f.svg, "bars");
    g.selectAll("g.gx").data([0]).join("g").attr("class", "gx axis grid-lines").attr("transform", `translate(0,${Hh - m.b})`)
      .call(d3.axisBottom(x).ticks(6).tickFormat(v => fmtSigned(v)).tickSize(-(Hh - m.t - m.b)))
      .call(s => s.select(".domain").remove());
    g.selectAll("line.zero").data([0]).join("line").attr("class", "zero").attr("stroke", C.text3)
      .attr("x1", x(0)).attr("x2", x(0)).attr("y1", m.t - 6).attr("y2", Hh - m.b);
    const row = g.selectAll("g.row").data(POS).join(e => { const r = e.append("g").attr("class", "row"); r.append("text").attr("class", "label name"); return r; })
      .attr("transform", p => `translate(0,${y(p)})`)
      .style("cursor", "pointer").on("click", (ev, p) => toggle("pos", POS.indexOf(p)))
      .attr("opacity", p => (shared.pos == null || POS[shared.pos] === p ? 1 : 0.3));
    hitRect(row, 0, -4, W, y.bandwidth() + 8).attr("fill", p => (POS[shared.pos] === p ? "rgba(240,230,210,.08)" : "transparent"));
    row.select("text.name").classed("strong", p => POS[shared.pos] === p).attr("x", m.l - 12).attr("y", y.bandwidth() / 2).attr("text-anchor", "end").attr("dominant-baseline", "middle").text(p => POS_NAME[p]);
    const bars = row.selectAll("g.b").data(p => SER.map(s => ({ ...s, p, v: s.get(p) ?? 0 })), d => d.k)
      .join(e => { const b = e.append("g").attr("class", "b"); b.append("path"); b.append("text").attr("class", "label val"); return b; });
    bars.select("path").attr("fill", d => d.color)
      .transition(t).attr("d", d => hbarPath(x(0), on(d) ? x(d.v) : x(0), yi(d.k), yi.bandwidth())).attr("opacity", d => (on(d) ? 1 : 0));
    bars.select("text").attr("y", d => yi(d.k) + yi.bandwidth() / 2).attr("dominant-baseline", "middle").attr("text-anchor", "end")
      .text(d => fmtSigned(d.v)).transition(t).attr("x", d => x(d.v) - 6).attr("opacity", d => (on(d) ? 1 : 0));
    tipOn(bars, d => ({ title: `${POS_NAME[d.p]} · ${d.label}`, rows: [{ label: "Diferença de ouro aos 15 min", value: fmtSigned(d.v) }] }));
    const bigTxt = { e1: [fmtSigned(h3.CBLOL_vs_all.gd15_mean_player), "de ouro por jogador, contra todos"],
      e2: [fmtSigned(h3.CBLOL_vs_LCK_LPL.gd15_mean_player), `contra LCK e LPL · 0 vitórias em ${h3.CBLOL_vs_LCK_LPL.games}`],
      e3: [fmtPct(h3.dpm_ratio), "do dano por minuto dos adversários"] }[step];
    const a = layer(f.svg, "ann");
    a.selectAll("text.big-ann").data([bigTxt]).join("text").attr("class", "big-ann").attr("x", m.l).attr("y", 38).text(d => d[0]);
    a.selectAll("text.big-sub").data([bigTxt]).join("text").attr("class", "label big-sub").attr("x", m.l).attr("y", 58).text(d => d[1]);
    legend(f.legendEl, SER.filter(on).map(s => ({ type: "sw", color: s.color, label: s.label })));
    f.hint("Clique em uma posição para ver os jogadores dela no explorador.");
  };
}

// ------------------------------------------------------------------ Epílogo: descobertas extras
(function discoveries() {
  const el = document.getElementById("discoveries");
  if (!el) return;
  const rest = LEAGUES.filter(g => g !== "CBLOL");
  const restBaron = d3.sum(rest, g => baron[g].k) / d3.sum(rest, g => baron[g].n);
  const items = [
    [`${H.vsAsia.filter(d => d.win).length} em ${H.vsAsia.length}`, `vitórias de times do CBLOL contra LCK e LPL em internacionais desde ${H.years[0]}.`],
    [fmtNum(pace.CBLOL.kpm, 2), `abates por minuto no CBLOL, menos que na LCK (${fmtNum(pace.LCK.kpm, 2)}) e na LPL (${fmtNum(pace.LPL.kpm, 2)}).`],
    [fmtPct(baron.CBLOL.rate), `de vitória para quem mata o primeiro Barão no CBLOL; nas outras ligas, ${fmtPct(restBaron)}.`],
    [`${fmtNum(aatrox.cblol / aatrox.asia, 1)}×`, "mais Aatrox no CBLOL do que na LCK e na LPL."],
  ];
  el.replaceChildren(...items.map(([n, p]) => {
    const d = document.createElement("div"); d.className = "discovery";
    const a = document.createElement("div"); a.className = "num"; a.textContent = n;
    const b = document.createElement("p"); b.textContent = p;
    d.append(a, b); return d;
  }));
})();

// ------------------------------------------------------------------ motor do scroll
const builders = { prologo, regioes, meta: metaChart, caos, cedo };
const sections = [...document.querySelectorAll(".scrolly")].map(sec => {
  const update = builders[sec.dataset.chart](frame(sec));
  const steps = [...sec.querySelectorAll(".step")];
  const state = { sec, update, steps, current: steps[0].dataset.step };
  update(state.current, false);
  steps[0].classList.add("is-active");
  return state;
});
const bySection = new Map(sections.map(s => [s.sec, s]));
const io = new IntersectionObserver(entries => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const s = bySection.get(e.target.closest(".scrolly"));
    s.steps.forEach(st => st.classList.toggle("is-active", st === e.target));
    const k = e.target.dataset.step;
    if (k !== s.current) { s.current = k; s.update(k, true); }
  }
}, { rootMargin: matchMedia("(max-width: 860px)").matches ? "-62% 0px -37% 0px" : "-48% 0px -48% 0px" });
sections.forEach(s => s.steps.forEach(st => io.observe(st)));

// Qualquer mudança na seleção compartilhada redesenha os gráficos da história no passo atual.
subscribe(() => sections.forEach(s => s.update(s.current, true)));

let rt;
addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => sections.forEach(s => s.update(s.current, false)), 150); });

const story$ = document.getElementById("historia"), bar = document.getElementById("progress-bar");
const onScroll = () => {
  const r = story$.getBoundingClientRect();
  const p = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
  bar.style.width = (p * 100).toFixed(1) + "%";
  bar.parentElement.style.opacity = r.bottom > 0 && r.top < innerHeight ? 1 : 0;
};
addEventListener("scroll", onScroll, { passive: true });
onScroll();
