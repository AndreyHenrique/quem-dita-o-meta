// Orquestra o estado do explorador e as visões coordenadas.
// Todo gráfico recebe os filtros e também serve de filtro: clicar ou arrastar nele muda o estado,
// e os demais são redesenhados. A seleção de liga, campeão, posição e ano passa por store.js,
// que também atualiza os gráficos da história (story.js).
import * as d3 from "https://cdn.jsdelivr.net/npm/d3@7.9.0/+esm";
import { loadData, filterRows, champStats, pairStats, presenceByPatch, goldCurve, wilson, presenceTable, adoptionBetween,
  fmtPct, fmtInt, fmtNum, fmtSigned } from "./data.js";
import { C, legend, winColor } from "./ui.js";
import { shared, publish, subscribe, LEAGUE_OF_REGION } from "./store.js";
import { timeline } from "./charts/timeline.js";
import { network } from "./charts/network.js";
import { scatter } from "./charts/scatter.js";
import { bars } from "./charts/bars.js";
import { patchLines, goldChart } from "./charts/lines.js";
import { ciBars, adoptionBars, divergingBars } from "./charts/leaguebars.js";
import { parcoords, playerKey } from "./charts/parcoords.js";
import { poolBars } from "./charts/pool.js";

const $ = id => document.getElementById(id);
const POS_KEYS = ["top", "jng", "mid", "bot", "sup"];
const POS_LABEL = ["Topo", "Selva", "Meio", "Atirador", "Suporte"];
const POS_PLURAL = ["topos", "caçadores (selva)", "meios", "atiradores", "suportes"];
const H3_ALL = "#a8a8b0";      // "contra todos": cinza claro; laranja continua sendo a Ásia
const SAME_PATCH = "#66666a";

const { meta, rows, players, insights } = await loadData();
const G = meta.groups, NP = meta.patches.length, CH = meta.champions;
const gi = id => meta.groupIndex[id];
const CBLOL = gi("CBLOL"), LCK = gi("LCK");
const defaultCompare = focus => (focus === LCK ? CBLOL : LCK);
const FULL = [0, NP - 1];
const isFull = r => r[0] === 0 && r[1] === NP - 1;
const rangeOfYear = y => { const idx = d3.range(NP).filter(i => meta.patchYear[i] === y); return [idx[0], idx[idx.length - 1]]; };
const PRESENCE = presenceTable(rows, NP);

const state = {
  league: CBLOL, compare: LCK, team: "", side: "all", range: [...FULL], rangeFromYear: false,
  gold: null, champ: null, pos: 3, year: 2026, player: null,
};

// ------------------------------------------------------------------ cabeçalho
const nGames = new Set(rows.map(r => r.gid)).size;
const tiles = [
  ["Partidas profissionais", fmtInt(nGames)],
  ["Campeões diferentes", String(CH.length)],
  ["Ligas + internacionais", "6 + 4"],
  ["Patches", String(NP)],
];
$("tiles").replaceChildren(...tiles.map(([l, v]) => {
  const d = document.createElement("div"); d.className = "tile";
  const a = document.createElement("div"); a.className = "label"; a.textContent = l;
  const b = document.createElement("div"); b.className = "value"; b.textContent = v;
  d.append(a, b); return d;
}));
$("data-range").textContent = `janeiro de 2025 a ${new Date(meta.updated + "T12:00").toLocaleDateString("pt-BR", { month: "long", year: "numeric" })} (${fmtInt(nGames)} partidas)`;

// ------------------------------------------------------------------ filtros
function fillSelect(sel, opts, value) {
  sel.replaceChildren(...opts.map(([v, l]) => { const o = document.createElement("option"); o.value = v; o.textContent = l; return o; }));
  sel.value = String(value);
}
function refreshLeagueControls() {
  fillSelect($("f-league"), G.map((g, i) => [i, g.label]), state.league);
  fillSelect($("f-compare"), G.map((g, i) => [i, g.label]).filter(([i]) => i !== state.league), state.compare);
}
function refreshTeams() {
  const teams = [...new Set(rows.filter(r => r.L === state.league).map(r => r.T))].map(t => [t, meta.teams[t]]).sort((a, b) => a[1].localeCompare(b[1]));
  fillSelect($("f-team"), [["", "Todos"], ...teams], state.team);
}
refreshLeagueControls(); refreshTeams();

function segment(id, onChange) {
  const el = $(id);
  const set = v => el.querySelectorAll("button").forEach(x => { const on = x.dataset.v === String(v); x.classList.toggle("on", on); x.setAttribute("aria-checked", on); });
  el.addEventListener("click", e => {
    const b = e.target.closest("button"); if (!b) return;
    set(b.dataset.v);
    onChange(b.dataset.v);
  });
  return set;
}

function setFocus(i) {
  state.league = i;
  if (state.compare === i) state.compare = defaultCompare(i);
  state.team = "";
  refreshLeagueControls(); refreshTeams();
  if (shared.league === G[i].id) publish({ league: null, region: null }); else updateAll();
}
$("f-league").addEventListener("change", e => setFocus(+e.target.value));
$("f-compare").addEventListener("change", e => {
  state.compare = +e.target.value;
  if (!publish({ league: G[state.compare].id, region: null })) updateAll();
});
$("f-team").addEventListener("change", e => { state.team = e.target.value; updateAll(); });
const setSide = segment("f-side", v => { state.side = v; updateAll(); });
const setPreset = segment("f-preset", v => choosePreset(v));
const setPosSeg = segment("p-pos", v => { if (!publish({ pos: +v })) renderPlayers(true); });
const setYearSeg = segment("p-year", v => { state.year = +v; state.player = null; pc.clear(); renderPlayers(true); });

/** Se o intervalo de patches fica inteiro num ano, a seção de jogadores mostra esse ano. */
function syncPlayerYear() {
  const y0 = meta.patchYear[state.range[0]], y1 = meta.patchYear[state.range[1]];
  if (y0 === y1 && state.year !== y0) { state.year = y0; state.player = null; pc.clear(); setYearSeg(y0); }
}
function applyRange(range, fromYear) {
  state.range = [...range];
  state.rangeFromYear = fromYear;
  tl.set(state.range);
  setPreset(isFull(range) ? "all" : fromYear ? meta.patchYear[range[0]] : null);
  syncPlayerYear();
}
function choosePreset(v) {
  if (v === "all") { applyRange(FULL, false); if (!publish({ year: null })) updateAll(); return; }
  applyRange(rangeOfYear(+v), true);
  if (!publish({ year: +v })) updateAll();
}
/** Intervalo escolhido arrastando (linha do tempo ou gráficos por patch). */
function brushRange(range) {
  if (range[0] === state.range[0] && range[1] === state.range[1]) return;
  applyRange(range, false);
  if (!publish({ year: null })) updateAll();
}

// ------------------------------------------------------------------ ações dos gráficos
const selectChamp = c => publish({ champ: c == null ? null : CH[c].n });
function compareWith(i) {
  if (i === state.league) return;
  publish({ league: shared.league === G[i].id ? null : G[i].id, region: null });
}
const goldActive = g => g && !(g[0] <= -6000 && g[1] >= 6000);
function brushGold(g) {
  const next = goldActive(g) ? g : null;
  if (JSON.stringify(next) === JSON.stringify(state.gold)) { renderMatch(); return; } // redesenha a faixa no lugar certo
  state.gold = next;
  updateAll();
}
const goldPass = r => !state.gold || (r.gd15 != null &&
  (state.gold[0] <= -6000 || r.gd15 >= state.gold[0]) && (state.gold[1] >= 6000 || r.gd15 <= state.gold[1]));
const goldLabel = () => {
  const [a, b] = state.gold;
  if (a <= -6000) return `${fmtSigned(b)} ou menos`;
  if (b >= 6000) return `${fmtSigned(a)} ou mais`;
  return `de ${fmtSigned(a)} a ${fmtSigned(b)}`;
};

// ------------------------------------------------------------------ visões
const tl = timeline($("timeline"), {
  patches: meta.patches,
  onBrush: (range, live) => {
    $("patch-label").textContent = `${meta.patches[range[0]]} – ${meta.patches[range[1]]}`;
    if (!live) brushRange(range);
  },
});
const net = network($("network"), { champions: CH, onSelect: selectChamp });
const sc = scatter($("scatter"), { champions: CH, onSelect: selectChamp });
const br = bars($("bars"), { champions: CH, onSelect: selectChamp });
const pres = patchLines($("presence"), { patches: meta.patches, yLabel: "presença no draft", H: 260, onBrush: brushRange });
const adop = adoptionBars($("adoption"), { onSelect: compareWith });
const gold = goldChart($("goldcurve"), { onBrush: brushGold });
const comeback = ciBars($("comeback"), { valueLabel: "Viradas", onSelect: compareWith });
const blue = ciBars($("blueside"), { ref: 0.5, valueLabel: "Vitórias do azul", domain: [0.4, 0.65], dot: true, onSelect: compareWith });
const bluePatch = patchLines($("bluepatch"), { patches: meta.patches, yLabel: "vitórias do lado azul", yDomain: [0.3, 0.75], ref: 0.5, H: 240, onBrush: brushRange });
const pc = parcoords($("parcoords"), {
  groups: G,
  onSelect: k => { state.player = k; renderPlayers(false); },
  onFilter: f => { renderTable(f); renderPool(f); renderSelection(); },
});
const pool = poolBars($("pool"), { champions: CH, onSelect: selectChamp });
const h3 = divergingBars($("h3"), {
  onSelect: key => { const p = POS_KEYS.indexOf(key); publish({ pos: shared.pos === p ? null : p }); },
});

// Busca de campeão
$("champ-list").replaceChildren(...CH.map(c => { const o = document.createElement("option"); o.value = c.n; return o; }));
$("champ-search").addEventListener("change", e => {
  const q = e.target.value.trim().toLowerCase();
  if (!q) { selectChamp(null); return; }
  const i = CH.findIndex(c => c.n.toLowerCase() === q);
  if (i >= 0) selectChamp(i);
  e.target.value = state.champ == null ? "" : CH[state.champ].n;
});
$("champ-clear").addEventListener("click", () => selectChamp(null));

let cache = {};
const leagueShort = i => G[i].id;
/** Nome da liga com artigo: "o CBLOL", "a LCK". */
const withArticle = i => (i === CBLOL ? "o CBLOL" : G[i].id === "INT" ? "o grupo dos internacionais" : `a ${G[i].id}`);
const sideFilter = () => ({ side: state.side, patchRange: state.range });
const colorOf = i => (i === state.league ? C.focus : i === state.compare ? C.compare : C.neutral);
const leagueLegend = () => [
  { type: "sw", color: C.focus, label: `${leagueShort(state.league)} (em foco)` },
  { type: "sw", color: C.compare, label: `${leagueShort(state.compare)} (comparada)` },
  { type: "sw", color: C.neutral, label: "demais" },
];
function setFinding(id, strong, rest = "") {
  const el = $(id);
  el.replaceChildren();
  if (strong) { const s = document.createElement("strong"); s.textContent = strong + " "; el.append(s); }
  el.append(document.createTextNode(rest));
}

function updateAll() {
  const focusBase = filterRows(rows, { league: state.league, ...sideFilter(), team: state.team });
  const focusRows = focusBase.filter(goldPass);
  const compareRows = filterRows(rows, { league: state.compare, ...sideFilter() });
  const stats = champStats(focusRows);
  const pairs = pairStats(focusRows);
  cache = { focusBase, focusRows, compareRows, stats, pairs };
  $("patch-label").textContent = `${meta.patches[state.range[0]]} – ${meta.patches[state.range[1]]}`;

  // Linha do tempo: partidas por patch (liga em foco + comparada), respeitando time e lado
  const cnt = d3.range(NP).map(p => ({ p, a: 0, b: 0 }));
  const seen = new Set();
  for (const r of rows) {
    if (r.L !== state.league && r.L !== state.compare) continue;
    if (state.side !== "all" && r.S !== +state.side) continue;
    if (r.L === state.league && state.team !== "" && r.T !== +state.team) continue;
    const key = r.gid + "-" + r.L;
    if (seen.has(key)) continue;
    seen.add(key);
    if (r.L === state.league) cnt[r.P].a++; else cnt[r.P].b++;
  }
  tl.render(cnt);
  legend($("timeline-legend"), [
    { type: "sw", color: C.focus, label: leagueShort(state.league) },
    { type: "sw", color: C.compare, label: leagueShort(state.compare) },
  ]);

  net.render({ stats, pairs, selected: state.champ });
  legend($("network-legend"), [
    { type: "ramp", gradient: `linear-gradient(90deg, ${winColor(0.4)}, ${winColor(0.5)}, ${winColor(0.6)})`, label: "anel: vitória de ≤40% a ≥60%" },
    { type: "ln", color: C.gold, label: "duplas do campeão selecionado" },
  ]);
  const teamTxt = state.team !== "" ? ` · ${meta.teams[+state.team]}` : "";
  const goldTxt = state.gold ? ` · ouro aos 15 ${goldLabel()}` : "";
  $("scatter-sub").textContent = `${leagueShort(state.league)}${teamTxt}${goldTxt} · ${fmtInt(stats.games)} partidas no recorte · campeões com ${Math.max(8, Math.round(stats.games * 0.03))} picks ou mais.`;
  renderMatch();
  updateChamp();
  renderAdoption();
  renderPlayers(false);
  renderH3();
  renderSelection();
}

/** Mudou só o campeão, a posição ou a região: não recalcula o recorte (a rede não se move). */
function updateLight() {
  renderMatch();
  updateChamp();
  renderAdoption();
  renderPlayers(false);
  renderH3();
  renderSelection();
}

function updateChamp() {
  const { stats, pairs } = cache;
  const c = state.champ;
  const partners = c == null ? [] : pairs.filter(p => p.a === c || p.b === c).sort((a, b) => b.n - a.n).slice(0, 5).map(p => (p.a === c ? p.b : p.a));
  net.select(c);
  sc.render({ stats, selected: c, partners });
  legend($("scatter-legend"), c == null
    ? [{ type: "dot", color: C.focus, label: `campeão (${leagueShort(state.league)})` }]
    : [{ type: "dot", color: C.text, label: CH[c].n }, { type: "dot", color: C.gold, label: "5 parceiros mais frequentes" }, { type: "dot", color: C.focus, label: "demais campeões" }]);
  const mode = br.render({ stats, pairs, selected: c });
  if (mode === "pairs") {
    $("bars-title").textContent = `Duplas mais frequentes com ${CH[c].n}`;
    $("bars-sub").textContent = "Jogos juntos no mesmo time · taxa de vitória da dupla e, entre parênteses, a diferença para a média do campeão, em pontos percentuais.";
    legend($("bars-legend"), [{ type: "sw", color: C.gold, label: "jogos juntos" }]);
  } else {
    $("bars-title").textContent = "Campeões mais presentes";
    // Com time, lado ou ouro filtrados, sobra um time por partida: a presença conta só as escolhas dele.
    const oneSide = state.team !== "" || state.side !== "all" || state.gold != null;
    $("bars-sub").textContent = "Presença = picks + bans, em % das partidas do recorte." + (oneSide ? " Com este filtro, contam só os picks e bans do time que passa nele." : "");
    legend($("bars-legend"), [{ type: "sw", color: C.focus, label: "pick" }, { type: "sw", color: C.neutral, label: "ban" }]);
  }
  // Presença por patch: campeão escolhido ou o mais presente do recorte.
  const pc0 = c ?? ([...stats.list].sort((a, b) => b.presence - a.presence)[0] || {}).c;
  const f = pc0 == null ? [] : presenceByPatch(rows, state.league, pc0, { side: state.side, team: state.team }, NP, state.team !== "" ? 4 : 10);
  const k = pc0 == null ? [] : presenceByPatch(rows, state.compare, pc0, { side: state.side }, NP, 10);
  $("presence-title").textContent = pc0 == null ? "Presença no draft por patch"
    : `Presença de ${CH[pc0].n} no draft por patch` + (c == null ? " (o mais presente; clique em outro campeão)" : "");
  pres.render({
    series: pc0 == null ? [] : [
      { name: leagueShort(state.league), color: C.focus, values: f.map(d => ({ ...d })) },
      { name: leagueShort(state.compare), color: C.compare, dash: true, values: k.map(d => ({ ...d })) },
    ], range: state.range, emptyText: "Sem partidas suficientes",
  });
  legend($("presence-legend"), [
    { type: "ln", color: C.focus, label: G[state.league].label },
    { type: "dash", color: C.compare, label: G[state.compare].label },
  ]);
}

function renderMatch() {
  const { focusBase, focusRows, compareRows } = cache;
  // A curva de ouro não é filtrada pelo próprio brush, para a seleção continuar visível sobre ela.
  const cf = goldCurve(focusBase), cc = goldCurve(compareRows);
  const series = [
    { name: leagueShort(state.league), color: C.focus, curve: cf },
    { name: leagueShort(state.compare), color: C.compare, dash: true, curve: cc },
  ];
  const c = state.champ;
  let withChamp = null, champRows = [];
  if (c != null) {
    champRows = focusBase.filter(r => r.picks.includes(c));
    withChamp = goldCurve(champRows);
    series.push({ name: `com ${CH[c].n}`, color: C.text, curve: withChamp });
  }
  gold.render({ series, selection: state.gold });
  legend($("goldcurve-legend"), [
    { type: "ln", color: C.focus, label: `${G[state.league].label}${cf.n ? "" : " (sem dados de ouro)"}` },
    { type: "dash", color: C.compare, label: `${G[state.compare].label}${cc.n ? "" : " (sem dados de ouro)"}` },
    ...(c != null ? [{ type: "ln", color: C.text, label: `${leagueShort(state.league)} com ${CH[c].n} no time` }] : []),
    { type: "dot", color: C.text3, label: "taxa observada por faixa" },
  ]);
  if (state.gold) {
    setFinding("gold-finding", `Filtro de ouro aos 15 min: ${goldLabel()}.`,
      `${fmtInt(focusRows.length)} partidas de ${leagueShort(state.league)}. A rede, a dispersão e as barras usam só elas.`);
  } else if (c != null) {
    const withGold = champRows.filter(r => r.gd15 != null);
    setFinding("gold-finding", `Com ${CH[c].n} no time (${leagueShort(state.league)}):`, champRows.length
      ? `${fmtInt(champRows.length)} partidas no recorte, ${fmtPct(d3.mean(champRows, r => r.W))} de vitórias, ${withGold.length ? fmtSigned(d3.mean(withGold, r => r.gd15)) : "–"} de ouro aos 15 min em média; saiu atrás em ${withChamp.comeback.n} e virou ${withChamp.comeback.k}.${withChamp.fit ? "" : " Poucas partidas para ajustar uma curva."}`
      : "nenhuma partida no recorte.");
  } else {
    setFinding("gold-finding", "Filtre por vantagem:", "arraste sobre o gráfico para a rede, a dispersão e as barras mostrarem só as partidas nessa faixa de ouro.");
  }

  // Viradas por liga (todas as ligas, mesmo recorte de patch e lado)
  const cb = G.map((g, i) => {
    const gc = goldCurve(filterRows(rows, { league: i, ...sideFilter() }));
    const [lo, hi] = wilson(gc.comeback.k, gc.comeback.n);
    return { i, label: g.id === "INT" ? "Internacionais" : g.id, value: gc.comeback.n ? gc.comeback.k / gc.comeback.n : 0, lo, hi, n: gc.comeback.n, color: colorOf(i), strong: i === state.league };
  }).filter(d => d.n >= 20).sort((a, b) => b.value - a.value);
  comeback.render({ data: cb });
  legend($("comeback-legend"), leagueLegend());
  const f = cb.find(d => d.i === state.league), k = cb.find(d => d.i === state.compare);
  if (f && k) {
    const overlap = f.lo <= k.hi && k.lo <= f.hi;
    setFinding("h2-finding", `${leagueShort(state.league)}: ${fmtPct(f.value)} de viradas; ${leagueShort(state.compare)}: ${fmtPct(k.value)}.`,
      `No recorte, os intervalos de confiança ${overlap ? "se sobrepõem" : "não se sobrepõem"}. No período todo, o CBLOL não tem mais viradas que LCK, LPL e LEC juntas (teste qui-quadrado, p = ${fmtNum(insights.h2.cblol_vs_top3.p_value, 2)}).`);
  } else setFinding("h2-finding", "", "Menos de 20 jogos com desvantagem no recorte para uma das ligas.");

  // Lado azul por liga (ignora o filtro de lado)
  const bl = G.map((g, i) => {
    const rs = filterRows(rows, { league: i, side: "0", patchRange: state.range });
    const k2 = d3.sum(rs, r => r.W), n = rs.length;
    const [lo, hi] = wilson(k2, n);
    return { i, label: g.id === "INT" ? "Internacionais" : g.id, value: n ? k2 / n : 0, lo, hi, n, color: colorOf(i), strong: i === state.league };
  }).filter(d => d.n >= 20).sort((a, b) => b.value - a.value);
  blue.render({ data: bl });
  legend($("blueside-legend"), leagueLegend());
  const allBlue = rows.filter(r => r.S === 0 && r.P >= state.range[0] && r.P <= state.range[1]);
  setFinding("blue-finding", `O lado azul venceu ${fmtPct(d3.mean(allBlue, r => r.W), 1)} das ${fmtInt(allBlue.length)} partidas do recorte.`,
    `No período inteiro (${fmtInt(insights.blue.ALL.n)} partidas) a vantagem é de ${fmtPct(insights.blue.ALL.blue_wr, 1)}, significativa (teste binomial, p < 0,001), e aparece em todas as ligas.`);

  // Lado azul por patch: média móvel de 3 patches
  const byPatch = L => {
    const cntp = d3.range(NP).map(() => ({ n: 0, w: 0 }));
    for (const r of rows) if (r.L === L && r.S === 0) { cntp[r.P].n++; cntp[r.P].w += r.W; }
    return d3.range(NP).map(p => {
      const win = [p - 1, p, p + 1].filter(i => i >= 0 && i < NP).map(i => cntp[i]);
      const n = d3.sum(win, d => d.n), w = d3.sum(win, d => d.w);
      return { p, v: n >= 12 ? w / n : null, games: n };
    });
  };
  bluePatch.render({ series: [
    { name: leagueShort(state.league), color: C.focus, values: byPatch(state.league) },
    { name: leagueShort(state.compare), color: C.compare, dash: true, values: byPatch(state.compare) },
  ], range: state.range });
  legend($("bluepatch-legend"), [
    { type: "ln", color: C.focus, label: G[state.league].label },
    { type: "dash", color: C.compare, label: G[state.compare].label },
  ]);
}

// ------------------------------------------------------------------ H1: quem adota primeiro (calculado no recorte)
function renderAdoption() {
  const focus = state.league, F = leagueShort(focus), c = state.champ;
  const data = d3.range(6).filter(i => i !== focus).map(o => {
    const a = adoptionBetween(PRESENCE, focus, o, state.range), O = leagueShort(o);
    let note = "", noteLong = "";
    if (c != null) {
      const i1 = a.firstFocus.get(c), i2 = a.firstOther.get(c);
      if (i1 === 0 && i2 === 0) {
        // Já acima de 30% nas duas no primeiro patch em comum: não dá para saber quem adotou antes.
        note = "já no início";
        noteLong = `${CH[c].n}: já passava de 30% nas duas no 1º patch em comum; fica fora da conta`;
      } else if (i1 != null && i2 != null) {
        const d = i1 - i2;
        note = d === 0 ? "juntos" : `${Math.abs(d)} ${d > 0 ? "depois" : "antes"}`;
        noteLong = d === 0 ? `${CH[c].n}: no mesmo patch` : `${CH[c].n}: ${F} ${Math.abs(d)} patch(es) ${d > 0 ? "depois" : "antes"}`;
      } else {
        note = i1 != null ? `só ${F}` : i2 != null ? `só ${O}` : "—";
        noteLong = `${CH[c].n}: ${i1 == null && i2 == null ? "não chegou a 30% em nenhuma das duas" : `só ${i1 != null ? F : O} chegou a 30%`}`;
      }
    }
    return { i: o, label: O, title: `${F} × ${O}`, earlier: a.earlier, same: a.same, later: a.later, champions: a.champions,
      common: a.common, selected: o === state.compare, note, noteLong };
  });
  const keys = [
    { k: "earlier", label: `${F} primeiro`, color: C.focus },
    { k: "same", label: "mesmo patch", color: SAME_PATCH },
    { k: "later", label: "a outra liga primeiro", color: C.compare },
  ];
  $("adoption-title").textContent = `Quando ${withArticle(focus)} adota um campeão`;
  adop.render({ data, keys });
  legend($("adoption-legend"), [
    ...keys.map(k => ({ type: "sw", color: k.color, label: k.label })),
    ...(c != null ? [{ type: "sw", color: "transparent", label: `à direita: quando ${withArticle(focus)} adotou ${CH[c].n}` }] : []),
  ]);
  if (focus === CBLOL && isFull(state.range)) {
    const ad = insights.h1.adoption, lck = ad.LCK, lpl = ad.LPL;
    const pl = insights.h1.lag_similarity.LCK.paired, pp = insights.h1.lag_similarity.LPL.paired;
    setFinding("h1-finding", "Campeão a campeão, o CBLOL não adota mais tarde que a Ásia.",
      `Contando só os patches que as duas ligas jogaram, ${fmtPct(lck.share_cblol_later)} dos campeões chegaram depois ao CBLOL que à LCK, ${fmtPct(lck.share_same_patch)} no mesmo patch e ${fmtPct(lck.share_cblol_earlier)} antes (p = ${fmtNum(lck.wilcoxon_p, 2)}); com a LPL, o quadro é o mesmo (p = ${fmtNum(lpl.wilcoxon_p, 2)}). ` +
      `Só o meta como um todo sugere atraso: em ${fmtPct(pl.share_prev_better)} dos patches, o CBLOL se parece mais com a LCK do patch anterior (r = ${fmtNum(pl.r_prev, 3)}) do que com a do mesmo patch (r = ${fmtNum(pl.r_same, 3)}; p = ${fmtNum(pl.wilcoxon_p, 2)}). Corrigido pelas cinco ligas testadas (Bonferroni), p = ${fmtNum(Math.min(1, 5 * pl.wilcoxon_p), 2)}: não é significativo. Com a LPL, o sinal não aparece (p = ${fmtNum(pp.wilcoxon_p, 2)}).`);
  } else {
    const d = data.find(x => x.selected) || data[0];
    setFinding("h1-finding", `No recorte, ${withArticle(focus)} em relação ${d.i === CBLOL ? "ao CBLOL" : `à ${d.label}`}:`,
      d.champions
        ? `${fmtPct(d.later)} dos campeões chegaram depois à liga em foco, ${fmtPct(d.same)} no mesmo patch e ${fmtPct(d.earlier)} antes (${d.champions} campeões, ${d.common} patches em comum).${d.champions < 15 ? " Amostra pequena." : ""} Os testes estatísticos do trabalho valem para o CBLOL no período completo.`
        : "não há campeões suficientes para comparar. Amplie o intervalo de patches.");
  }
}

// ------------------------------------------------------------------ Jogadores
$("p-clear").addEventListener("click", () => { pc.clear(); renderPlayers(false); });
$("p-search").addEventListener("change", e => {
  const name = e.target.value.trim().toLowerCase();
  const p = popPlayers().filter(p => p.name.toLowerCase() === name).sort((a, b) => b.n - a.n)[0];
  if (p) { state.player = playerKey(p); renderPlayers(false); }
});

function popPlayers() {
  const domestic = new Set([0, 1, 2, 3, 4, 5]);
  return players.filter(p => p.Y === state.year && p.pos === state.pos && (domestic.has(p.L) || p.L === state.league || p.L === state.compare));
}
const selectedPlayer = () => players.find(p => playerKey(p) === state.player);

function renderPlayers(resetDefault) {
  const pop = popPlayers();
  const teamName = state.team === "" ? null : meta.teams[+state.team];
  const inTeam = p => teamName == null || (p.team === teamName && p.L === state.league);
  const current = pop.find(p => playerKey(p) === state.player);
  const users = state.champ == null ? [] : pop.filter(p => inTeam(p) && p.champs.includes(state.champ));
  const keep = current && !resetDefault && inTeam(current) && (!users.length || current.champs.includes(state.champ));
  if (!keep) {
    const base = users.length ? users : pop.filter(inTeam);
    const best = [...base].sort((a, b) => (b.L === state.league) - (a.L === state.league) || b.n - a.n)[0];
    state.player = best ? playerKey(best) : null;
  }
  $("pc-title").textContent = `Perfil dos ${POS_PLURAL[state.pos]} em ${state.year}: percentil em relação à mesma posição`;
  const sel = pop.find(p => playerKey(p) === state.player);
  $("p-list").replaceChildren(...[...new Set(pop.map(p => p.name))].sort().map(n => { const o = document.createElement("option"); o.value = n; return o; }));
  $("p-search").value = sel ? sel.name : "";
  pc.render({ players: pop, focusL: state.league, compareL: state.compare, selected: state.player, champion: state.champ, teamName });
  legend($("pc-legend"), [
    { type: "ln", color: C.text, label: sel ? `${sel.name} (${sel.team})` : "jogador escolhido" },
    { type: "ln", color: C.focus, label: G[state.league].id },
    { type: "dash", color: C.compare, label: `média ${G[state.compare].id}` },
    { type: "ln", color: C.compare, label: G[state.compare].id },
    { type: "ln", color: C.neutral, label: "outras ligas" },
  ]);
}
function renderTable(f) {
  const list = f.list;
  const t = $("p-table");
  const sorted = [...list].sort((a, b) => b.n - a.n);
  $("pc-count").textContent = `(${list.length})`;
  const parts = [];
  if (state.team !== "") parts.push(`time ${meta.teams[+state.team]}`);
  if (state.champ != null && f.champActive) parts.push(`campeão ${CH[state.champ].n} (entre os 3 mais jogados)`);
  $("pc-filters").textContent = state.champ != null && !f.champActive
    ? `Nenhum dos ${POS_PLURAL[state.pos]} no filtro tem ${CH[state.champ].n} entre os 3 mais jogados; o campeão não filtra esta seção.`
    : parts.length ? `Filtrado por ${parts.join(" e ")}.` : "";
  const head = document.createElement("tr");
  ["Jogador", "Time", "Liga", "Jogos", "V%", "KDA", "Dif. ouro 15 min"].forEach((h, i) => {
    const th = document.createElement("th"); th.textContent = h; if (i >= 3) th.className = "num"; head.append(th);
  });
  const body = sorted.slice(0, 80).map(p => {
    const tr = document.createElement("tr"); tr.className = "row" + (playerKey(p) === state.player ? " sel" : "");
    const cells = [p.name, p.team, G[p.L].id, String(p.n), fmtPct(p.w / p.n), fmtNum(p.kda, 2), fmtSigned(p.gd15)];
    cells.forEach((c, i) => {
      const td = document.createElement("td");
      if (i === 2) { const dot = document.createElement("span"); dot.className = "lg-dot"; dot.style.background = colorOf(p.L); td.append(dot); }
      td.append(document.createTextNode(c)); if (i >= 3) td.className = "num"; tr.append(td);
    });
    tr.addEventListener("click", () => { state.player = playerKey(p); renderPlayers(false); });
    return tr;
  });
  t.replaceChildren(head, ...body);
}
function renderPool(f) {
  const sel = selectedPlayer();
  $("pool-title").textContent = `Campeões dos ${f.base.length} jogadores no filtro`;
  pool.render({ players: f.base, selected: state.champ, playerChamps: sel ? sel.champs : [] });
  legend($("pool-legend"), [
    { type: "sw", color: C.neutral, label: "jogadores que o têm entre os 3 mais jogados" },
    ...(sel ? [{ type: "dot", color: "transparent", ring: C.text, label: `campeões de ${sel.name}` }] : []),
    ...(state.champ != null ? [{ type: "sw", color: C.gold, label: "campeão selecionado" }] : []),
  ]);
}

function renderH3() {
  const h = insights.h3;
  const toMap = arr => Object.fromEntries(arr.map(d => [d.position, d.gd15]));
  const groups = POS_KEYS.map((k, i) => ({ key: k, label: POS_LABEL[i] }));
  const all = toMap(h.CBLOL_vs_all.by_position), asia = toMap(h.CBLOL_vs_LCK_LPL.by_position);
  const sel = shared.pos == null ? null : POS_KEYS[shared.pos];
  h3.render({ groups, selected: sel, series: [
    { name: "vs. todos os adversários", color: H3_ALL, values: all, n: h.CBLOL_vs_all.games },
    { name: "vs. LCK e LPL", color: C.compare, values: asia, n: h.CBLOL_vs_LCK_LPL.games },
  ] });
  legend($("h3-legend"), [
    { type: "sw", color: H3_ALL, label: `vs. todos os adversários (${h.CBLOL_vs_all.games} jogos)` },
    { type: "sw", color: C.compare, label: `vs. LCK e LPL (${h.CBLOL_vs_LCK_LPL.games} jogos)` },
  ]);
  if (sel) {
    setFinding("h3-finding", `${POS_LABEL[shared.pos]}: ${fmtSigned(asia[sel])} de ouro aos 15 min contra LCK e LPL.`,
      `Contra todos os adversários, ${fmtSigned(all[sel])}. O perfil e a tabela mostram os jogadores da posição. A amostra internacional é pequena.`);
  } else {
    setFinding("h3-finding", "Na média, os brasileiros chegam aos 15 minutos atrás em todas as posições, mais na selva, no meio e no atirador.",
      `Contra LCK e LPL, o déficit médio é de ${fmtSigned(h.CBLOL_vs_LCK_LPL.gd15_mean_player)} de ouro por jogador e o resultado foi 0 vitória em ${h.CBLOL_vs_LCK_LPL.games} jogos. ` +
      `O dano por minuto também é menor (${fmtPct(h.dpm_ratio)} do dos adversários), mas isso é em parte consequência de estar perdendo. A amostra é pequena: contra LCK e LPL, a margem de erro do topo inclui zero.`);
  }
}

function renderVerdicts() {
  const ad = insights.h1.adoption, h2 = insights.h2.by_league, b = insights.blue, h = insights.h3;
  const items = [
    { tag: "part", t: "Não confirmada", h: "H1 · O meta chega com atraso",
      p: `Campeão a campeão, não vimos atraso: o CBLOL adota junto com LCK e LPL (${fmtPct(ad.LCK.share_cblol_later)} depois, ${fmtPct(ad.LCK.share_cblol_earlier)} antes da LCK). Só o meta como um todo lembra o da LCK do patch anterior (em ${fmtPct(insights.h1.lag_similarity.LCK.paired.share_prev_better)} dos patches), um sinal que não é significativo ao corrigir pelas cinco ligas (p = ${fmtNum(Math.min(1, 5 * insights.h1.lag_similarity.LCK.paired.wilcoxon_p), 2)}).` },
    { tag: "no", t: "Refutada", h: "H2 · Mais viradas no CBLOL",
      p: `Quem perde por 1.500 de ouro aos 15 vira ${fmtPct(h2.CBLOL.comeback_rate)} das vezes no CBLOL, contra ${fmtPct(h2.LCK.comeback_rate)} na LCK e ${fmtPct(h2.LPL.comeback_rate)} na LPL. A liga das viradas é a LEC (${fmtPct(h2.LEC.comeback_rate)}).` },
    { tag: "yes", t: "Confirmada", h: "Lado azul tem vantagem",
      p: `O azul vence ${fmtPct(b.ALL.blue_wr, 1)} de ${fmtInt(b.ALL.n)} partidas (p < 0,001). No CBLOL, ${fmtPct(b.CBLOL.blue_wr, 1)}. A vantagem existe em todas as ligas analisadas.` },
    { tag: "part", t: "Confirmada com ressalvas", h: "H3 · A diferença está no início do jogo",
      p: `Contra times da LCK e da LPL, os brasileiros chegam aos 15 min com ${fmtSigned(h.CBLOL_vs_LCK_LPL.gd15_mean_player)} de ouro por jogador. O dano também é menor, mas é consequência de perder. São só ${h.CBLOL_vs_LCK_LPL.games} jogos, e a diferença de ouro aos 15 min não é comparável entre ligas domésticas.` },
  ];
  $("verdicts").replaceChildren(...items.map(it => {
    const d = document.createElement("div"); d.className = "verdict";
    const tg = document.createElement("span"); tg.className = `tag ${it.tag}`; tg.textContent = (it.tag === "yes" ? "✓ " : it.tag === "no" ? "✕ " : "≈ ") + it.t;
    const h4 = document.createElement("h4"); h4.textContent = it.h;
    const p = document.createElement("p"); p.textContent = it.p;
    d.append(tg, h4, p); return d;
  }));
}

// ------------------------------------------------------------------ barra de filtros ativos
function activeFilters() {
  const items = [];
  const add = (label, remove) => items.push({ label, remove });
  if (state.league !== CBLOL) add(`Liga em foco: ${leagueShort(state.league)}`, () => setFocus(CBLOL));
  if (shared.league != null || state.compare !== defaultCompare(state.league)) {
    add(`Comparando com: ${leagueShort(state.compare)}`, () => {
      state.compare = defaultCompare(state.league);
      $("f-compare").value = String(state.compare);
      if (!publish({ league: null, region: null })) updateAll();
    });
  }
  if (shared.region && !LEAGUE_OF_REGION[shared.region]) add(`Região no histórico: ${shared.region}`, () => publish({ region: null }));
  if (state.team !== "") add(`Time: ${meta.teams[+state.team]}`, () => { state.team = ""; $("f-team").value = ""; updateAll(); });
  if (state.side !== "all") add(`Lado: ${state.side === "0" ? "azul" : "vermelho"}`, () => { state.side = "all"; setSide("all"); updateAll(); });
  if (!isFull(state.range)) add(`Patches: ${meta.patches[state.range[0]]} a ${meta.patches[state.range[1]]}`, () => choosePreset("all"));
  if (state.gold) add(`Ouro aos 15: ${goldLabel()}`, () => { state.gold = null; updateAll(); });
  if (state.champ != null) add(`Campeão: ${CH[state.champ].n}`, () => publish({ champ: null }));
  const axes = pc.active();
  if (axes.length) add(`Eixos: ${axes.join(", ")}`, () => { pc.clear(); renderPlayers(false); });
  if (shared.pos != null) add(`Posição: ${POS_LABEL[shared.pos]}`, () => publish({ pos: null }));
  if (shared.year != null && shared.year < 2025) add(`Ano no histórico: ${shared.year}`, () => publish({ year: null }));
  return items;
}
function renderSelection() {
  const el = $("selection");
  const items = activeFilters();
  el.hidden = items.length === 0;
  document.body.classList.toggle("has-selection", items.length > 0);
  if (!items.length) { el.replaceChildren(); return; }
  const title = document.createElement("span"); title.className = "sel-title"; title.textContent = "Filtros ativos";
  const chips = items.map(it => {
    const b = document.createElement("button"); b.className = "chip"; b.type = "button";
    b.setAttribute("aria-label", `Remover filtro ${it.label}`);
    const x = document.createElement("span"); x.setAttribute("aria-hidden", "true"); x.textContent = "✕";
    b.append(document.createTextNode(it.label), x);
    b.addEventListener("click", it.remove);
    return b;
  });
  const clear = document.createElement("button"); clear.className = "chip clear"; clear.type = "button"; clear.textContent = "Limpar tudo";
  clear.addEventListener("click", clearAll);
  const go = document.createElement("a"); go.href = "#explorar"; go.textContent = "ver no explorador";
  el.replaceChildren(title, ...chips, clear, go);
}
function clearAll() {
  state.league = CBLOL; state.compare = LCK; state.team = ""; state.side = "all"; state.gold = null;
  refreshLeagueControls(); refreshTeams(); setSide("all");
  applyRange(FULL, false);
  pc.clear();
  state.year = 2026; state.player = null; setYearSeg(2026);
  publish({ league: null, champ: null, pos: null, region: null, year: null });
  updateAll();
}

// ------------------------------------------------------------------ seleção compartilhada com a história
subscribe(changed => {
  let rangeChanged = false;
  if ("league" in changed) {
    if (shared.league && gi(shared.league) !== state.league) state.compare = gi(shared.league);
    else if (!shared.league) state.compare = defaultCompare(state.league);
    $("f-compare").value = String(state.compare);
  }
  if ("champ" in changed) {
    state.champ = shared.champ ? meta.champByName.get(shared.champ) ?? null : null;
    $("champ-search").value = state.champ == null ? "" : shared.champ;
  }
  if ("pos" in changed) {
    state.pos = shared.pos ?? 3;
    state.player = null;
    pc.clear();
    setPosSeg(state.pos);
  }
  if ("year" in changed) {
    // O explorador cobre 2025 e 2026; anos anteriores destacam só o histórico internacional.
    if (shared.year === 2025 || shared.year === 2026) applyRange(rangeOfYear(shared.year), true);
    else if (state.rangeFromYear) applyRange(FULL, false);
    // O intervalo pode ter mudado antes do publish (linha do tempo, botões): recalcula o recorte sempre.
    rangeChanged = true;
  }
  if (rangeChanged || "league" in changed) updateAll(); else updateLight();
});

// ------------------------------------------------------------------ inicialização
updateAll();
renderVerdicts();
// Link compartilhável: ?campeao=Rumble pré-seleciona um campeão.
const qp = new URLSearchParams(location.search).get("campeao");
if (qp && meta.champByName.has(qp)) publish({ champ: qp });
let rt;
window.addEventListener("resize", () => {
  clearTimeout(rt);
  rt = setTimeout(updateAll, 200);
});
