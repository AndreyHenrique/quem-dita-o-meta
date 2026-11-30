"""Dados da história em scrollytelling -> docs/data/story.json

Calcula as descobertas que o site narra além das hipóteses (que vêm de 04_insights.py):
  history     desempenho internacional por região, 2014-2026 (todos os CSVs em data/raw)
  pace        duração e abates por minuto nas ligas, 2025-2026
  objectives  taxa de vitória de quem conquista primeiro cada objetivo
  comeback20  viradas estando 5 mil de ouro atrás aos 20 minutos
  signature   campeões que o CBLOL escolhe mais/menos que LCK e LPL
  sync        campeões cuja presença sobe e cai junto no CBLOL e na LCK
"""
from __future__ import annotations

import importlib.util
import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy import stats

ROOT = Path(__file__).resolve().parent.parent
RAW = ROOT / "data" / "raw"
PROC = ROOT / "data" / "processed"
OUT = ROOT / "docs" / "data"

spec = importlib.util.spec_from_file_location("insights", Path(__file__).with_name("04_insights.py"))
ins = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ins)
DOMESTIC = ins.DOMESTIC

# ------------------------------------------------------------------ histórico
REGION = {"CBLOL": "CBLOL", "LTA S": "CBLOL", "LCK": "LCK", "OGN": "LCK", "LPL": "LPL",
          "LEC": "LEC", "EU LCS": "LEC", "LCS": "LCS", "NA LCS": "LCS", "LTA N": "LCS",
          "LMS": "PCS", "PCS": "PCS", "LCP": "PCS", "VCS": "VCS", "LJL": "LJL", "TCL": "TCL",
          "LLA": "LLA", "OPL": "OCE", "LCO": "OCE", "LCL": "CIS"}
# Times de internacionais cuja liga doméstica não está nos CSVs daquele ano.
MANUAL_REGION = {
    (2014, "KaBuM! Esports"): "CBLOL", (2014, "Samsung Blue"): "LCK", (2014, "Samsung White"): "LCK",
    (2014, "NaJin White Shield"): "LCK", (2014, "EDward Gaming"): "LPL", (2014, "Oh My God"): "LPL",
    (2014, "Royal Club"): "LPL", (2014, "Taipei Assassins"): "PCS", (2014, "ahq eSports Club"): "PCS",
    (2014, "Dark Passage"): "TCL",
    (2015, "paiN Gaming"): "CBLOL", (2015, "EDward Gaming"): "LPL", (2015, "Invictus Gaming"): "LPL",
    (2015, "LGD Gaming"): "LPL", (2015, "Bangkok Titans"): "SEA",
    (2017, "GAM Esports"): "VCS", (2017, "Young Generation"): "VCS", (2017, "Isurus"): "LLA",
    (2017, "Kaos Latin Gamers"): "LLA", (2017, "Lyon Gaming"): "LLA",
    (2018, "Kaos Latin Gamers"): "LLA", (2018, "Movistar R7"): "LLA", (2018, "inf"): "LLA",
    (2018, "Ascension Gaming"): "SEA", (2019, "MEGA"): "SEA",
}
INTL = {"WLDs": "Mundial", "MSI": "MSI", "FST": "First Stand", "EWC": "Esports World Cup"}


def history() -> dict:
    rows = []
    for y in range(2014, 2027):
        f = RAW / f"{y}_LoL_esports_match_data_from_OraclesElixir.csv"
        if not f.exists():
            continue
        h = pd.read_csv(f, low_memory=False, usecols=["gameid", "league", "date", "position", "teamname", "result"])
        h = h[h["position"] == "team"].copy()
        h["year"] = pd.to_datetime(h["date"], errors="coerce").dt.year.fillna(y).astype(int)
        rows.append(h)
    H = pd.concat(rows, ignore_index=True)
    dom = H[H["league"].isin(REGION)].assign(region=lambda d: d["league"].map(REGION))
    reg = (dom.groupby(["year", "teamname"])["region"].agg(lambda s: s.value_counts().index[0]).to_dict())
    reg.update(MANUAL_REGION)
    I = H[H["league"].isin(INTL)].copy()
    I["region"] = [reg.get((y, t)) for y, t in zip(I["year"], I["teamname"])]
    opp = I[["gameid", "teamname", "region"]].rename(columns={"teamname": "opp", "region": "opp_region"})
    I = I.merge(opp, on="gameid")
    I = I[(I["teamname"] != I["opp"]) & I["region"].notna() & I["opp_region"].notna()]
    I = I[I["region"] != I["opp_region"]]  # confronto interno não diz nada sobre a região

    rank = I.groupby("region")["result"].agg(["size", "sum"])
    rank = rank[rank["size"] >= 30]
    ranking = sorted(({"region": k, "n": int(v["size"]), "w": int(v["sum"])} for k, v in rank.iterrows()),
                     key=lambda d: -d["w"] / d["n"])
    # Série anual de todas as regiões do ranking: no site, clicar numa barra acrescenta a linha da região.
    by_year = {}
    for r in [d["region"] for d in ranking]:
        g = I[I["region"] == r].groupby("year")["result"].agg(["size", "sum"])
        by_year[r] = [{"y": int(y), "n": int(v["size"]), "w": int(v["sum"])} for y, v in g.iterrows()]
    br = I[I["region"] == "CBLOL"]
    va = br[br["opp_region"].isin(["LCK", "LPL"])].sort_values("date")
    vs_asia = [{"year": int(r.year), "event": INTL[r.league], "team": r.teamname, "opp": r.opp,
                "oppRegion": r.opp_region, "win": int(r.result), "date": str(r.date)[:10]} for r in va.itertuples()]
    vs_region = br.groupby("opp_region")["result"].agg(["size", "sum"])
    return {
        "years": [int(min(I["year"])), int(max(I["year"]))],
        "byYear": by_year, "ranking": ranking, "vsAsia": vs_asia,
        "cblolVsRegion": {k: {"n": int(v["size"]), "w": int(v["sum"])} for k, v in vs_region.iterrows()},
        "games": int(I["gameid"].nunique()),
    }


# ------------------------------------------------------------------ 2025-2026
def team_rows() -> pd.DataFrame:
    teams = pd.read_parquet(PROC / "teams.parquet")
    cols = ["gameid", "side", "ckpm", "teamkills", "firstblood", "firstdragon", "firsttower", "firstbaron",
            "golddiffat20"]
    raw = []
    for y in (2025, 2026):
        f = RAW / f"{y}_LoL_esports_match_data_from_OraclesElixir.csv"
        d = pd.read_csv(f, low_memory=False, usecols=cols + ["position"])
        raw.append(d[d["position"] == "team"].drop(columns="position"))
    return teams.merge(pd.concat(raw), on=["gameid", "side"], how="left")


def ci_mean(x: np.ndarray) -> list[float]:
    m, se = float(np.mean(x)), float(stats.sem(x))
    return [m - 1.96 * se, m + 1.96 * se]


def pace(T: pd.DataFrame) -> dict:
    g1 = T.drop_duplicates("gameid")
    out = {}
    for grp in DOMESTIC:
        d = g1[g1["grp"] == grp]
        k = d["ckpm"].dropna().values
        out[grp] = {"games": int(len(d)), "minutes": float(np.median(d["gamelength"]) / 60),
                    "kpm": float(k.mean()), "kpm_ci": ci_mean(k),
                    "kills": float(d["teamkills"].sum() * 2 / len(d)) if len(d) else None}
    cb = g1.loc[g1["grp"] == "CBLOL", "ckpm"].dropna()
    tests = {o: float(stats.mannwhitneyu(cb, g1.loc[g1["grp"] == o, "ckpm"].dropna()).pvalue) for o in ["LCK", "LPL"]}
    return {"by_league": out, "p_vs": tests}


def objectives(T: pd.DataFrame) -> dict:
    dom = T[T["grp"].isin(DOMESTIC)]
    out = {}
    for obj in ["firstblood", "firstdragon", "firsttower", "firstbaron"]:
        d = dom[dom[obj] == 1]
        by = {}
        for grp in DOMESTIC:
            s = d.loc[d["grp"] == grp, "result"]
            k, n = int(s.sum()), int(len(s))
            by[grp] = {"k": k, "n": n, "rate": k / n if n else None, "ci": list(ins.wilson(k, n))}
        cb = d[d["grp"] == "CBLOL"]["result"]; rest = d[d["grp"] != "CBLOL"]["result"]
        table = [[int(cb.sum()), int(len(cb) - cb.sum())], [int(rest.sum()), int(len(rest) - rest.sum())]]
        out[obj] = {"by_league": by, "all": float(d["result"].mean()),
                    "p_cblol_vs_rest": float(stats.chi2_contingency(table)[1])}
    return out


def comeback20(T: pd.DataFrame, gap: int = 5000) -> dict:
    d = T[T["grp"].isin(DOMESTIC) & (T["golddiffat20"] <= -gap)]
    by = {}
    for grp in DOMESTIC:
        s = d.loc[d["grp"] == grp, "result"]
        k, n = int(s.sum()), int(len(s))
        by[grp] = {"k": k, "n": n, "rate": k / n if n else None, "ci": list(ins.wilson(k, n))}
    cb = d[d["grp"] == "CBLOL"]["result"]; rest = d[d["grp"] != "CBLOL"]["result"]
    p = stats.fisher_exact([[int(cb.sum()), int(len(cb) - cb.sum())], [int(rest.sum()), int(len(rest) - rest.sum())]])[1]
    return {"gap": gap, "by_league": by, "p_cblol_vs_rest": float(p)}


def signature(players: pd.DataFrame, top: int = 5, floor: float = 0.06) -> dict:
    dom = players[players["grp"].isin(DOMESTIC)]

    def rate(d):
        return d["champion"].value_counts() / d["gameid"].nunique()

    cmp_ = pd.DataFrame({"cblol": rate(dom[dom["grp"] == "CBLOL"]),
                         "asia": rate(dom[dom["grp"].isin(["LCK", "LPL"])])}).fillna(0)
    cmp_ = cmp_[(cmp_["cblol"] >= floor) | (cmp_["asia"] >= floor)]
    cmp_["diff"] = cmp_["cblol"] - cmp_["asia"]
    pick = lambda d: [{"champ": c, "cblol": float(r.cblol), "asia": float(r.asia)} for c, r in d.iterrows()]
    return {"more": pick(cmp_.sort_values("diff", ascending=False).head(top)),
            "less": pick(cmp_.sort_values("diff").head(top)),
            "games": {"CBLOL": int(dom[dom["grp"] == "CBLOL"]["gameid"].nunique()),
                      "asia": int(dom[dom["grp"].isin(["LCK", "LPL"])]["gameid"].nunique())}}


def sync(teams: pd.DataFrame, players: pd.DataFrame) -> dict:
    """Exemplos de campeões cuja presença sobe e cai junto no CBLOL e na LCK (o meta é sincronizado).

    A distribuição do atraso de adoção (corrigida, só patches em comum) vem de 04_insights.py.
    """
    picks = players.pivot_table(index=["gameid", "side"], columns="position", values="champion", aggfunc="first").reset_index()
    bans = []
    for y in (2025, 2026):
        f = RAW / f"{y}_LoL_esports_match_data_from_OraclesElixir.csv"
        bans.append(pd.read_csv(f, usecols=["gameid", "side", "position", "ban1", "ban2", "ban3", "ban4", "ban5"],
                                low_memory=False).query("position == 'team'").drop(columns="position"))
    draft = teams.merge(picks, on=["gameid", "side"]).merge(pd.concat(bans), on=["gameid", "side"], how="left")
    pres, games = ins.presence_table(draft)
    patches = sorted(draft["patch"].unique(), key=ins.patch_key)
    n_of = pres.set_index(["grp", "champ", "patch"])["n"]

    def series(grp: str, champ: str) -> list:
        g = games.xs(grp, level="grp") if grp in games.index.get_level_values("grp") else pd.Series(dtype=float)
        out = []
        for i, p in enumerate(patches):
            win = patches[max(0, i - 1): i + 2]
            gg = sum(int(g.get(q, 0)) for q in win)
            nn = sum(int(n_of.get((grp, champ, q), 0)) for q in win)
            ok = gg >= ins.MIN_PATCH_GAMES and int(g.get(p, 0)) > 0
            out.append(round(nn / gg, 4) if ok else None)
        return out

    champs = pres[pres["grp"].isin(["CBLOL", "LCK"])].groupby("champ")["presence"].max()
    champs = champs[champs >= 0.5].index
    scored = []
    for c in champs:
        a, b = np.array(series("CBLOL", c), dtype=float), np.array(series("LCK", c), dtype=float)
        m = ~np.isnan(a) & ~np.isnan(b)
        if m.sum() < 12:
            continue
        # Campeão presente no período quase todo nas duas ligas: um lançamento no meio da série (0% e depois um pico)
        # daria correlação alta sem mostrar sincronia de verdade.
        if min((a[m] >= 0.03).mean(), (b[m] >= 0.03).mean()) < 0.7:
            continue
        r = float(np.corrcoef(a[m], b[m])[0, 1])
        swing = float(np.nanmax(a) - np.nanmin(a))
        scored.append((c, r, swing))
    best = sorted(scored, key=lambda s: -(s[1] * s[2]))[:3]
    ex = [{"champ": c, "r": r, "cblol": series("CBLOL", c), "lck": series("LCK", c), "lpl": series("LPL", c)}
          for c, r, _ in best]
    return {"patches": patches, "examples": ex, "nChamps": len(scored),
            "medianR": round(float(np.median([s[1] for s in scored])), 4)}


def main() -> None:
    teams = pd.read_parquet(PROC / "teams.parquet")
    players = pd.read_parquet(PROC / "players.parquet")
    T = team_rows()
    out = {"history": history(), "pace": pace(T), "objectives": objectives(T), "comeback20": comeback20(T),
           "signature": signature(players), "sync": sync(teams, players)}
    (OUT / "story.json").write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    h = out["history"]
    print("Histórico:", h["years"], "jogos:", h["games"])
    for r in h["ranking"]:
        print(f"  {r['region']:6} {r['w']}/{r['n']} = {r['w'] / r['n']:.3f}")
    print("  CBLOL x região:", h["cblolVsRegion"])
    print("  CBLOL x LCK/LPL:", [(d["year"], d["event"], d["team"], d["opp"], d["win"]) for d in h["vsAsia"] if d["win"]],
          f"{sum(d['win'] for d in h['vsAsia'])}/{len(h['vsAsia'])}")
    print("Ritmo:", {k: (round(v["minutes"], 1), round(v["kpm"], 3)) for k, v in out["pace"]["by_league"].items()},
          "p:", out["pace"]["p_vs"])
    for k, v in out["objectives"].items():
        print(f"Objetivo {k}: geral {v['all']:.3f} | CBLOL {v['by_league']['CBLOL']['rate']:.3f} "
              f"p={v['p_cblol_vs_rest']:.4f} |", {g: round(x["rate"], 3) for g, x in v["by_league"].items()})
    c = out["comeback20"]
    print("Viradas -5k@20:", {g: (x["k"], x["n"]) for g, x in c["by_league"].items()}, "p=", round(c["p_cblol_vs_rest"], 4))
    print("Assinatura +:", [(d["champ"], round(d["cblol"], 3), round(d["asia"], 3)) for d in out["signature"]["more"]])
    print("Assinatura -:", [(d["champ"], round(d["cblol"], 3), round(d["asia"], 3)) for d in out["signature"]["less"]])
    print("Sincronia (CBLOL x LCK):", [(e["champ"], round(e["r"], 2)) for e in out["sync"]["examples"]])


if __name__ == "__main__":
    main()
