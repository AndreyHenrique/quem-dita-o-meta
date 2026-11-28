// Seleção compartilhada entre a história e o explorador. Um clique em qualquer gráfico publica aqui,
// e todos os gráficos que assinam se redesenham com a mesma seleção.
//   league: id da liga destacada ("LEC"), que no explorador vira a liga comparada
//   champ:  nome do campeão
//   pos:    posição, 0 (topo) a 4 (suporte)
//   region: região do histórico internacional ("VCS"); year: ano do histórico
export const shared = { league: null, champ: null, pos: null, region: null, year: null };
const subscribers = new Set();

export function publish(patch) {
  const changed = {};
  for (const [k, v] of Object.entries(patch)) if (shared[k] !== v) { shared[k] = v; changed[k] = v; }
  const any = Object.keys(changed).length > 0;
  if (any) subscribers.forEach(f => f(changed));
  return any;
}
export const subscribe = f => { subscribers.add(f); };
/** Clicar de novo no mesmo item desfaz a seleção. */
export const toggle = (key, value) => publish({ [key]: shared[key] === value ? null : value });

// Ligas do explorador e a região correspondente no histórico internacional.
export const REGION_OF_LEAGUE = { CBLOL: "CBLOL", LCK: "LCK", LPL: "LPL", LEC: "LEC", LCS: "LCS", LCP: "PCS" };
export const LEAGUE_OF_REGION = Object.fromEntries(Object.entries(REGION_OF_LEAGUE).map(([l, r]) => [r, l]));
