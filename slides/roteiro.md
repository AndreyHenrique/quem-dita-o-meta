# Roteiro de apresentação — Quem dita o meta? (checkpoint, 5 min)

Slides: https://claude.ai/artifact/SjznusmU31jHTRkyqb1ubN (as mesmas falas estão nas notas do apresentador).
Site: https://andreyhenrique.github.io/quem-dita-o-meta/ (local: `python -m http.server 8765 --directory docs` → http://localhost:8765).

## Antes de gravar

- [ ] Enviar o `main` para o GitHub (`git push --force-with-lease origin main`) e esperar 1 a 2 minutos; sem isso, o site publicado ainda mostra a H1 antiga.
- [ ] Plano B para a demonstração: o site local, com o `main` em uso.
- [ ] Slides em modo apresentação, com as notas do apresentador visíveis.
- [ ] Site aberto em outra aba, na seção "O meta", sem campeão selecionado.
- [ ] Quem está falando passa os slides.
- [ ] Ensaiar uma vez com cronômetro: alvo de 5:00.

## Divisão e tempo

| # | Slide | Quem fala | Início | Duração |
| --- | --- | --- | --- | --- |
| 1 | Capa | Andrey | 0:00 | 15 s |
| 2 | O problema | Andrey | 0:15 | 30 s |
| 3 | Os dados | Célio | 0:45 | 25 s |
| 4 | A solução | Célio | 1:10 | 30 s |
| 5 | O site | Andrey | 1:40 | 50 s |
| 6 | H1 · atraso do meta | Célio | 2:30 | 35 s |
| 7 | H2 · viradas | Andrey | 3:05 | 30 s |
| 8 | Os jogadores | Célio | 3:35 | 20 s |
| 9 | H3 · a diferença começa cedo | Célio | 3:55 | 30 s |
| 10 | O que mudou | Andrey | 4:25 | 20 s |
| 11 | Onde estamos | Andrey | 4:45 | 15 s |

## Falas

### 1. Capa · Andrey · 15 s

Olá! Somos Andrey e Célio, e este é o checkpoint do nosso projeto final, “Quem dita o meta?”. Comparamos o CBLOL com as ligas mais fortes de League of Legends, usando todas as partidas profissionais de 2025 e 2026.

### 2. O problema · Andrey · 30 s

A cobertura do cenário para em tabelas de classificação, e as perguntas que a comunidade discute quase nunca são respondidas com dados. Olhamos por três perspectivas, o meta, a partida e os jogadores, com uma hipótese em cada. H1: o CBLOL copia o meta asiático com atraso. H2: no CBLOL há mais viradas. H3: a diferença para as ligas de topo começa cedo no jogo. E, de bônus, se o lado azul tem vantagem.

### 3. Os dados · Célio · 25 s

Os dados são do Oracle’s Elixir, um arquivo por ano com doze linhas por partida: dez jogadores e dois times. Dos quase vinte mil jogos de 2025 e 2026, ficamos com 5.579, das seis ligas principais e dos internacionais. A LTA Sul virou CBLOL, a LTA Norte virou LCS, e a LPL de 2025, sem dados de ouro, entra só nas análises de draft.

### 4. A solução · Célio · 30 s

O site segue o pedido da disciplina: tudo em D3, com três gráficos básicos, dispersão, barras e linhas, e dois especiais. A rede de sinergia, porque duplas de campeões são um dado de rede, e as coordenadas paralelas no lugar do radar, que usa área e ângulo e não compara dezenas de jogadores. E as visões são coordenadas: os filtros e a seleção de campeão atualizam tudo junto.

### 5. O site · Andrey · 50 s

Na tela:

1. Na busca de campeão, escolha Rumble.
2. Mostre a rede, a dispersão e as barras de duplas.
3. Troque a liga para LCK no topo.
4. Arraste o brush da linha do tempo para os patches de 2026.

Aqui está o site, já com dados reais. Clico no Rumble: a rede destaca as duplas dele em dourado, a dispersão marca os parceiros e as barras mostram se cada dupla vence mais ou menos que o Rumble sozinho. Agora troco a liga para a LCK e recorto só os patches de 2026: todas as visões se refazem juntas.

### 6. H1 · atraso do meta · Célio · 35 s

O que os dados responderam. Na H1 achamos e corrigimos um erro nosso. A primeira análise dizia que o CBLOL adota os campeões um patch depois da Ásia, mas era o calendário: o CBLOL não joga alguns patches, como o 15.01. Comparando só os patches que as duas ligas jogaram, não há atraso: em relação à LCK, 36% dos campeões chegam depois, 28% no mesmo patch e 36% antes. Sobra um sinal fraco: em 68% dos patches, o meta do CBLOL lembra o da LCK do patch anterior.

### 7. H2 · viradas · Andrey · 30 s

A H2 foi refutada. As curvas de vitória por vantagem de ouro do CBLOL e da LCK quase se sobrepõem. Quem está 1.500 de ouro atrás aos 15 minutos vira 16% dos jogos no CBLOL, contra 17% na LCK e 15% na LPL, sem diferença estatística. A liga das viradas é a LEC. E o bônus: o lado azul vence 54% das partidas, em todas as ligas.

### 8. Os jogadores · Célio · 20 s

Na seção de jogadores, cada linha é um atirador de 2026, em percentis da posição, e arrastar sobre um eixo filtra os jogadores. Aqui percebemos um problema: a diferença de ouro aos 15 minutos é medida contra o rival da mesma liga, então não serve para comparar regiões.

### 9. H3 · a diferença começa cedo · Célio · 30 s

Por isso a H3 passou a ser testada só nos internacionais, onde o brasileiro enfrenta o coreano e o chinês direto. Contra LCK e LPL, os jogadores dos times do CBLOL chegam aos 15 minutos com quase 600 de ouro a menos, em todas as posições, e perderam os 14 jogos. Confirmada, mas com ressalvas: a amostra é pequena, e o dano menor é consequência de estar perdendo.

### 10. O que mudou · Andrey · 20 s

Em relação à proposta: incluímos LCS, LCP e a Esports World Cup, mantivemos os jogos parciais no draft e levamos a H3 para os internacionais. O lado azul ganhou intervalo de confiança, a rede ganhou os ícones dos campeões e corrigimos o cálculo do atraso da H1.

### 11. Onde estamos · Andrey · 15 s

Resumindo: H1 com sinal fraco, H2 refutada, lado azul confirmado e H3 com ressalvas. Até a entrega, no dia 1º, o site vira uma história em scrollytelling, com versão para celular e testes com colegas. Obrigado!
