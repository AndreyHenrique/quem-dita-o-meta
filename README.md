# Quem dita o meta?

**O CBLOL e o cenário competitivo de League of Legends visto pelos dados**: projeto final de Visualização de Dados (UFC, 2026.2).

Equipe: Andrey Henrique de Abreu Carneiro (555740) e Célio Renan Pereira Costa Araújo (554118).

**Site:** https://andreyhenrique.github.io/quem-dita-o-meta/

O site tem duas partes, ambas em D3.js:

**1. A história (scrollytelling).** Cada capítulo tem um gráfico fixo que muda a cada passo do texto:

| Capítulo | Pergunta | Gráfico |
|---|---|---|
| Prólogo | Quantas vezes o CBLOL venceu LCK e LPL desde 2014? | um quadrado por jogo |
| 1. Treze anos atrás da Ásia | Como o CBLOL se sai nos internacionais? | barras por região → linhas por ano |
| 2. Quem dita o meta? O patch. | O CBLOL copia o meta asiático com atraso? (H1) | presença por patch → barras empilhadas → halteres |
| 3. O mito do CBLOL caótico | O CBLOL tem mais lutas e mais viradas? (H2) | ponto + IC por liga (abates/min, viradas, Barão, lado azul) |
| 4. A diferença começa cedo | Onde os brasileiros perdem para a Ásia? (H3) | barras divergentes por posição |
| Epílogo | O que os dados responderam | vereditos e descobertas |

Cada passo tem link direto (ex.: `#passo-c3`).

**2. O explorador (visões coordenadas).** Filtros globais (liga, liga comparada, time, lado, intervalo de patches com *brush*) e seleção de campeão compartilhada entre:

- **O meta**: rede de sinergia de campeões (grafo de força), dispersão pick × vitória, barras de presença/duplas e presença por patch.
- **A partida**: vitória × vantagem de ouro aos 15 min (regressão logística), taxa de viradas e lado azul por liga.
- **Os jogadores**: coordenadas paralelas com *brush* em percentis por posição, tabela filtrada e os confrontos dos brasileiros nos internacionais.

## Estrutura

```
pipeline/            # Python: download, limpeza, agregações e testes estatísticos
  01_download.py     # CSVs do Oracle's Elixir (Google Drive)
  02_champions.py    # campeões do Data Dragon (Riot)
  03_build.py        # limpeza 2025-2026 + JSONs do explorador (docs/data)
  04_insights.py     # H1, H2, lado azul, H3 -> docs/data/insights.json
  05_story.py        # descobertas da história (inclui o histórico 2014-2026) -> docs/data/story.json
docs/                # site estático (GitHub Pages serve esta pasta)
  index.html, css/style.css
  js/story.js        # motor do scrollytelling e gráficos da história
  js/main.js, data.js, ui.js, charts/*.js   # explorador
  data/              # games.json, players.json, meta.json, insights.json, story.json
data/raw/            # CSVs brutos 2014-2026 (fora do git)
slides/              # deck do checkpoint, capturas e roteiro do vídeo
```

## Como reproduzir

```bash
pip install -r requirements.txt
python pipeline/01_download.py   # se o Drive bloquear, baixe os CSVs manualmente para data/raw/
python pipeline/02_champions.py
python pipeline/03_build.py
python pipeline/04_insights.py
python pipeline/05_story.py      # lê também os CSVs de 2014 a 2024
python -m http.server 8765 --directory docs   # abra http://localhost:8765
```

## Dados e decisões

- [Oracle's Elixir](https://oracleselixir.com/tools/downloads): partidas profissionais, 12 linhas por jogo (10 jogadores + 2 times).
- [Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon): nomes, classes e ícones dos campeões.

- LTA Sul (2025) → CBLOL e LTA Norte (2025) → LCS; os playoffs cruzados da LTA vão para a região de cada equipe. O ano é o do calendário da partida.
- Partidas com cobertura parcial (LPL 2025) entram nas estatísticas de draft, mas não nas de ouro aos 15 min.
- **H1 (atraso do meta)**: a adoção de um campeão (primeiro patch com ≥ 30% de presença) só é comparada nos patches que as duas ligas jogaram. Sem isso, um patch que só a outra liga jogou (ex.: 15.01, antes de o CBLOL começar) virava um atraso falso; a primeira versão da análise tinha esse erro.
- **Histórico internacional**: a região de cada time vem da liga doméstica em que ele mais jogou no ano; para 2014–2015 (sem ligas asiáticas e brasileira nos CSVs) e alguns times de ligas menores, a região foi preenchida à mão em `05_story.py`. Confrontos entre times da mesma região ficam de fora.
- **H3**: a diferença de ouro aos 15 min é medida contra o oponente direto, então só é comparável entre regiões nos torneios internacionais.

*League of Legends* é marca da Riot Games, que não endossa este projeto.
