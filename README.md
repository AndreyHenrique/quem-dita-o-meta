# Quem dita o meta?

**O CBLOL e o cenário competitivo de League of Legends visto pelos dados**: projeto final de Visualização de Dados (UFC, 2026.2).

Equipe: Andrey Henrique de Abreu Carneiro (555740) e Célio Renan Pereira Costa Araújo (554118).

**Site:** https://quem-dita-o-meta.vercel.app (também no GitHub Pages: https://andreyhenrique.github.io/quem-dita-o-meta/)

## Entrega

| Material | Onde |
|---|---|
| Site interativo | https://quem-dita-o-meta.vercel.app |
| Código-fonte | este repositório: `pipeline/` (Python) e `docs/` (D3.js) |
| Apresentação final (PDF) | [entrega/apresentacao.pdf](entrega/apresentacao.pdf) |
| Capturas de tela do site | [entrega/screenshots.pdf](entrega/screenshots.pdf), com legendas; imagens soltas em [entrega/screenshots/](entrega/screenshots/) |
| Roteiro da apresentação (15 min) | [slides/final/roteiro.md](slides/final/roteiro.md) |

## Divisão do trabalho

- **Andrey e Célio:** o pipeline inicial em Python, do download dos dados aos testes das hipóteses.
- **Célio:** a preparação dos dados.
- **Andrey:** o storytelling final, a história em scrollytelling que abre o site.

## Como rodar o site

Não há etapa de build: os dados já processados estão em `docs/data`. Na raiz do repositório:

```bash
python3 -m http.server
```

Abra http://localhost:8000; a página leva ao site, que fica em `docs/`. É preciso internet, porque o D3, as fontes e os ícones dos campeões vêm de CDNs. Para refazer os dados a partir dos CSVs, veja [Como reproduzir os dados](#como-reproduzir-os-dados).

## O problema e as perguntas

Sobre o CBLOL circulam ideias fortes: que o Brasil copia o meta da Ásia com atraso, que aqui os jogos são mais caóticos, que a distância para as ligas de topo é grande. Tabelas de classificação não dizem se isso é verdade, nem **onde** o Brasil fica para trás.

| | Pergunta | Onde é respondida |
|---|---|---|
| Q1 | Quão longe o CBLOL está das regiões de topo, e isso mudou desde 2014? | capítulo 1: quadrados, barras e linhas |
| Q2 | O CBLOL copia o meta asiático com atraso? (H1) | capítulo 2; presença por patch e adoção |
| Q3 | Que campeões e duplas formam o meta de cada liga, e o que o Brasil joga de diferente? | capítulo 2; rede, dispersão e barras |
| Q4 | O CBLOL é mais caótico, com mais lutas e viradas? (H2) | capítulo 3; ouro × vitória e viradas por liga |
| Q5 | O lado do mapa dá vantagem? | capítulo 3; lado azul por liga e por patch |
| Q6 | Onde os brasileiros perdem para a Ásia, e como são os jogadores? (H3) | capítulo 4; coordenadas paralelas, campeões, H3 e tabela |

## O site

Tem duas partes, ambas em D3.js:

**1. A história (scrollytelling).** Cada capítulo tem um gráfico fixo que muda a cada passo do texto. Cada passo tem link direto (ex.: `#passo-c3`).

**2. O explorador.** Filtros globais (liga, liga comparada, time, lado e intervalo de patches) e três seções: o meta, a partida e os jogadores.

No fim da página, a seção *Como as visualizações foram escolhidas* justifica cada forma e o papel de cada cor.

## Tipos de gráfico

- **Básicos:** barras (ordenadas, 100% empilhadas e divergentes), linhas, dispersão, pontos com intervalo de confiança, halteres e um quadrado por jogo.
- **Especiais:** **rede de força** (sinergia entre campeões, um dado de relações) e **coordenadas paralelas** (oito métricas por jogador, no lugar de um radar).

## Visões coordenadas

Os 18 gráficos (5 da história e 13 do explorador) servem de filtro e respondem aos outros. A seleção de liga, campeão, posição e ano é compartilhada entre a história e o explorador ([docs/js/store.js](docs/js/store.js)). Uma barra no pé da tela lista os filtros ativos e permite desfazê-los.

| Gráfico | Ação | O que filtra |
|---|---|---|
| Linha do tempo, presença por patch, lado azul por patch | arrastar | intervalo de patches |
| Curva de ouro | arrastar | partidas por faixa de ouro aos 15 min (rede, dispersão e barras) |
| Rede, dispersão, barras, halteres, campeões dos jogadores | clicar | campeão |
| Viradas, lado azul, adoção, ponto com intervalo (história) | clicar | liga comparada |
| Barras de regiões | clicar | região no histórico e, se for uma das ligas, a comparada |
| Quadrados e linhas anuais | clicar | ano |
| Barras de ouro por posição (história e H3) | clicar | posição dos jogadores |
| Coordenadas paralelas | arrastar eixos, clicar | jogadores na tabela e no gráfico de campeões |

No celular, o arrasto nos gráficos por patch e na curva de ouro fica desligado para não travar a rolagem; o período se filtra pela linha do tempo.

O filtro de lado não se aplica à seção dos jogadores, porque os dados deles são somados por ano. O histórico anterior a 2025 existe só na história.

## Cores

Cada cor tem um papel fixo: azul para a liga em foco, laranja para a liga comparada (na história, a Ásia), cinza para o contexto, dourado para destaque e seleção, branco para o item escolhido. A escala divergente vermelho–cinza–azul aparece só na taxa de vitória do anel da rede. O par azul e laranja foi validado para daltonismo, e há legenda ou rótulo direto nos gráficos.

## Estrutura

```
pipeline/            # Python: download, limpeza, agregações e testes estatísticos
  01_download.py     # CSVs do Oracle's Elixir (Google Drive)
  02_champions.py    # campeões do Data Dragon (Riot)
  03_build.py        # limpeza 2025-2026 + JSONs do explorador (docs/data)
  04_insights.py     # H1, H2, lado azul, H3 -> docs/data/insights.json
  05_story.py        # descobertas da história (inclui o histórico 2014-2026) -> docs/data/story.json
index.html           # leva ao site quando se roda python3 -m http.server na raiz
docs/                # site estático (GitHub Pages serve esta pasta)
  index.html, css/style.css
  js/store.js        # seleção compartilhada entre a história e o explorador
  js/story.js        # motor do scrollytelling e gráficos da história
  js/main.js, data.js, ui.js, charts/*.js   # explorador
  data/              # games.json, players.json, meta.json, insights.json, story.json
data/raw/            # CSVs brutos 2014-2026 (fora do git)
slides/              # deck do checkpoint, capturas e roteiro do vídeo
slides/final/        # apresentação final (15 min): slides, imagens, roteiro e gerador do PDF
entrega/             # apresentacao.pdf e capturas do site final
```

## Como reproduzir os dados

```bash
pip install -r requirements.txt
python pipeline/01_download.py   # baixa 2025 e 2026; baixe os CSVs de 2014 a 2024 (e estes, se o Drive bloquear) manualmente para data/raw/
python pipeline/02_champions.py
python pipeline/03_build.py
python pipeline/04_insights.py
python pipeline/05_story.py      # lê também os CSVs de 2014 a 2024
python -m http.server 8765 --directory docs   # abra http://localhost:8765
node slides/final/render_pdf.mjs   # gera entrega/apresentacao.pdf (precisa do Edge e do Node 22+)
```

## Dados e decisões

- [Oracle's Elixir](https://oracleselixir.com/tools/downloads): partidas profissionais, 12 linhas por jogo (10 jogadores + 2 times).
- [Data Dragon](https://developer.riotgames.com/docs/lol#data-dragon): nomes, classes e ícones dos campeões.

- LTA Sul (2025) → CBLOL e LTA Norte (2025) → LCS; os playoffs cruzados da LTA vão para a região de cada equipe. O ano é o do calendário da partida.
- Partidas com cobertura parcial (LPL 2025, 126 partidas da LPL 2026 e 12 internacionais de 2025) entram nas estatísticas de draft, mas não nas de ouro aos 15 min.
- **H1 (atraso do meta)**: a adoção de um campeão (primeiro patch com ≥ 30% de presença) só é comparada nos patches que as duas ligas jogaram. Sem isso, um patch que só a outra liga jogou (ex.: 15.01, antes de o CBLOL começar) virava um atraso falso; a primeira versão da análise tinha esse erro. A semelhança com a LCK do patch anterior (p = 0,02) não é significativa ao corrigir pelas cinco ligas testadas (Bonferroni, p = 0,09).
- **Sincronia**: Gwen, Kalista e Yone são os exemplos mais visíveis; a correlação mediana CBLOL × LCK de 42 campeões frequentes é 0,82 (médias móveis de 3 patches).
- **Histórico internacional**: a região de cada time vem da liga doméstica em que ele mais jogou no ano; para 2014–2015 (sem ligas asiáticas e brasileira nos CSVs) e alguns times de ligas menores, a região foi preenchida à mão em `05_story.py`. Confrontos entre times da mesma região ficam de fora.
- **Adoção no explorador**: recalculada no navegador, com a mesma regra do pipeline, para responder ao intervalo de patches. No período completo, os resultados são os mesmos. Os valores-p valem para o CBLOL no período completo.
- **H3**: a diferença de ouro aos 15 min é medida contra o oponente direto, então só é comparável entre regiões nos torneios internacionais. São 14 jogos contra LCK e LPL; no topo, o intervalo de 95% inclui zero (−859 a +249).

*League of Legends* é marca da Riot Games, que não endossa este projeto.
