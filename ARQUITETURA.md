# Manager Sem Espera — Arquitetura (marco 1)

> Jogo de manager de futebol **single-player, offline, sem cronômetros reais**, inspirado nas mecânicas do gênero
> (OSM e afins): treino por setor, olheiro, lista de transferências, slots de venda, preparação de partida.
> Nome provisório: **Manager Sem Espera** (troca fácil em `src/ui/i18n/pt-BR.ts`).

## 0. Leitura dos 8 prints (o que vira tela)

| Print | Tela | O que aproveito |
|---|---|---|
| 1, 8 | Home / Próxima partida | Escudos + overall do time, "PARTIDA N", VS, manager de cada lado, forma (V/E/D), árbitro com termômetro, cards: Desafios, Preparação da partida (Péssimo→Excelente), Treino (cones), Vender jogadores, mini-tabela (posições vizinhas), card de evento/notícia. Menu lateral com Treino, Estádio, Analista, Diretoria, Imprensa, Patrocinadores, Médico, Advogado, Rivais. |
| 2 | Elenco | Cabeçalho Posição/Objetivo/Formação/Valor; Maior nota / Craque / Artilheiro; campinho com Gol/Zag/Mei/Ata + "Time"; tabela agrupada por setor com IDD, NAC, POS, ATA, DEF, MÉD, CF, MOR, STATUS, VALOR. |
| 3 | Treino | 4 professores (Ata, Mei, Zag, Gol) + Treinador universal bloqueado; carta do jogador com % de chance; ciclo restante; "Treino instantâneo" pago em créditos; nível do centro de treino. |
| 4, 6 | Mercado › Lista | Abas Lista/Olheiro/Vender 0/4/Negociações/Transferências; filtros por setor; coluna TIME + manager; tag SALE; preço. |
| 5 | Mercado › Olheiro | 6 filtros (posição, posição específica, qualidade, idade, nacionalidade, liga) + "Começar". |
| 7 | Mercado › Vender | 4 slots "Espaço vazio" + "Selecionar". |

**Dedução importante dos prints:** `MÉD = (ATA + DEF) / 2` (Minteh 82/24 → 53; Upamecano 19/88 → 53).
O "overall" exibido na carta depende da posição: atacantes → ATA, defensores/goleiros → DEF, meias → MÉD
(meias têm ATA e DEF próximos). Adoto o mesmo modelo de atributos.

**Identidade própria:** sem nome, logo, mascote, personagens ou arte do OSM. Mantenho a organização de telas
típica do gênero e uma paleta parecida (azul-marinho, dourado, ciano, botões verdes), mas com layout, avatares
(SVG procedurais) e escudos (SVG gerados) próprios.

---

## 1. Stack (decidido)

- **Vite + React 18 + TypeScript** (strict). Estado da UI com **Zustand** (leve, funciona fora do React).
- **Vitest** para testes; **tsx** para rodar scripts de calibração em Node.
- **IndexedDB** via `idb` (saves); `localStorage` só para configurações.
- **PWA** via `vite-plugin-pwa` (Workbox, precache de tudo → offline total).
- Fonte condensada embutida via `@fontsource/barlow-condensed` (OFL, funciona offline).
- Sons via **Web Audio API** (sintetizados, sem arquivos).
- Nenhum backend, nenhuma rede em runtime.

## 2. Estrutura de pastas

```
/data                     JSON editáveis (ver §6)
/src
  /sim                    NÚCLEO PURO (zero import de React/DOM) — roda em browser, worker e Node
    rng.ts                PRNG com seed (sfc32) + hash(seed, chave) para sub-sementes
    types.ts              modelos (§3)
    world.ts              createWorld(), advanceDay(), advanceUntil(cond)
    /data                 loader + validação dos JSON, gerador procedural de jogadores/nomes
    /player               ratings, valor/salário, envelhecimento, treino
    /team                 formações, escalação ótima, overall por setor
    /match                motor minuto a minuto, eventos, notas, pênaltis
    /competition          liga (pontos corridos + desempates), copa (mata-mata ida/volta),
                          grupos, fase de liga suíça (Champions), classificação continental
    /calendar             geração do calendário da temporada (dias de jogo)
    /economy              finanças, estádio, patrocínios, prêmios
    /market               listagem, preço, negociação, olheiro
    /ai                   manager CPU: escalação, treino, compras, vendas, finanças, personalidade
    /season               fim de temporada: idade, evolução, aposentadoria, regens, prêmios, acesso/descenso
    /career               manager humano: XP/nível, créditos, diretoria, demissão
    /news                 geração de notícias
  /worker                 sim.worker.ts (lotes: semana, até a próxima partida, temporada inteira)
  /persist                saves (IndexedDB), export/import .json, migrações de schema
  /ui                     React: screens/, components/, i18n/, theme/, audio/
/scripts                  calibrate-matches.ts, simulate-seasons.ts, check-data.ts
/tests                    vitest
```

## 3. Modelos de dados (resumo)

```ts
type Pos = 'GL'|'ZE'|'ZC'|'ZD'|'LE'|'LD'|'VOL'|'MC'|'MEI'|'PE'|'PD'|'AT';
type Sector = 'GOL'|'DEF'|'MEI'|'ATA';

Player {
  id, name, shortName, age, birthDay, nationality, positions: Pos[],   // 1ª = principal
  ata, def,                 // 1..99 ; med = (ata+def)/2 derivado
  potential,                // teto oculto; a UI mostra estimativa (★) com incerteza
  fitness, morale,          // CF e MOR 0..100
  form: number[],           // últimas 5 notas
  injury?: {type, daysLeft}, suspension?: {matches, comp?}, yellowCards: Record<compId, n>,
  clubId | null, shirt, contractUntil, wage, value,      // value recalculado, nunca "flutua"
  traits: {injuryProne, consistency},                     // ocultos, 0..1
  stats: SeasonStats (gols, assist, jogos, nota média, desarmes, defesas, cartões),
  history: SeasonSummary[]  // 1 linha por temporada (limita tamanho do save)
}

Club {
  id, name, shortName, country, leagueId, reputation (1..100), colors, crest: CrestSpec,
  managerId, squad: playerId[], tactics: Tactics, lineup: Lineup,
  finances: {cash, wageBill, ledger: MonthlyLedger[]}, stadium: {capacity, ticketPrice, level},
  trainingCenterLevel, trainers: TrainerSlot[], sponsors: Sponsor[], transferList: Listing[]
}

Manager { id, name, avatar: AvatarSpec, personality: 'formador'|'gastador'|'defensivo'|'ofensivo'|'equilibrado',
          toughness (0..1, dureza na negociação), isHuman }

Tactics { formation: '4-3-3'|'4-3-3-A'|'4-4-2'|'4-2-3-1'|'3-5-2'|'5-3-2'|'4-5-1'|'3-4-3',
          style: 'ofensivo'|'equilibrado'|'defensivo'|'contra-ataque',
          pressing: 1..3, defensiveLine: 1..3, penaltyTaker, freeKickTaker, captain }

Competition { id, type: 'league'|'cup'|'groups+ko'|'swiss+ko', season, stages, fixtures, standings }
Fixture { id, compId, stage, dayIndex, home, away, leg?, result?: MatchResult }
GameDay { index, date, fixtureIds, marketOpen, flags }      // o calendário é uma lista de GameDays

World {
  schemaVersion, seed, rngState, season, dayIndex, calendar: GameDay[],
  players: Record<id, Player>, clubs, managers, competitions, leagues,
  market: {listings, offers, history}, news: NewsItem[] (ring buffer),
  human: {managerId, clubId, xp, level, credits, scout, boardConfidence, prep},
  settings: SimSettings
}
```

O `World` é um objeto **JSON puro** (sem classes, sem Map) → serializa direto para IndexedDB/arquivo e
passa para o Worker por `postMessage`. Estimativa: ~5–7 mil jogadores, save de 2–4 MB (comprimido com
`CompressionStream` no IndexedDB; export em .json legível).

## 4. Tempo: "dias de jogo"

- **GameDay = uma data do calendário com algo acontecendo** (fim de semana de liga ou meio de semana de
  copa/continental). Uma temporada tem ~85–90 dias de jogo (ago → mai) + fase final em junho (Mundial).
- `advanceDay(world, humanDecisions)` executa, em ordem fixa:
  1. minha partida (já jogada ao vivo na UI, ou simulada agora);
  2. demais partidas do dia;
  3. pós-jogo: cansaço/recuperação, lesões, suspensões, moral, forma, notas, estatísticas;
  4. ciclos de treino (`settings.trainingPerDay` = 1..3), olheiro, respostas de negociações;
  5. IA da CPU (escalações, treino, mercado — escalonado: cada clube avalia o mercado ~1 vez a cada 3–5 dias);
  6. finanças (salários/receitas proporcionais ao dia), diretoria, notícias, autosave.
- Atalhos: **Avançar dia**, **Até minha próxima partida**, **Avançar 1 semana**, **Simular até o fim da temporada**
  (os lotes rodam no Web Worker com barra de progresso; dia único roda na thread principal).
- **Modo sem esperas**: treino e olheiro concluem no mesmo dia. Configurável: treino por dia (1x/2x/3x),
  duração do olheiro (0–3 dias, padrão 1).
- **Calendário único ago–mai para todas as ligas, incluindo o Brasileirão** (decisão de simplicidade;
  calendário real brasileiro fica como possível toggle futuro). Mercado: aberto o ano todo (padrão) ou janelas
  jul–ago e jan (toggle).

## 5. Motor de partida

- **Determinístico por partida**: semente = `hash(worldSeed, fixtureId)`. Assistir ao vivo ou simular dá o
  **mesmo resultado**, a menos que eu mude tática/substitua durante o jogo (aí o RNG segue a partir dali).
- Implementado como máquina de estados `MatchSim` com `step()` por minuto → o modo ao vivo chama `step()`
  em ritmo de relógio; o modo instantâneo chama até o fim. Eventos são dados (`{min, type, team, players}`);
  a **narração é gerada na UI** a partir dos eventos (i18n), então o modo instantâneo não paga texto.
- Por minuto: posse ∝ força do meio-campo (MEI efetivo, ajustado por estilo/pressão) → chance de ataque →
  qualidade da chance (ATA do setor atacante vs DEF + linha defensiva) → finalização (no alvo?) → gol vs GL.
  Paralelo: faltas, cartões (rigor do árbitro 1–5), pênaltis, impedimentos, lesões (∝ CF baixa e
  `injuryProne`), substituições da IA (cansaço, lesão, placar), acréscimos, prorrogação + pênaltis.
- Rating efetivo de cada jogador em campo = atributo × fator de posição (fora de posição perde 10–25%)
  × CF × moral × forma; mandante +3–4%; preparação da partida −2%..+3%.
- Notas 0–10 por jogador (base 6.0 + eventos), Craque da partida, Time da Rodada, estatísticas (posse,
  finalizações, no alvo, escanteios, faltas, cartões).
- **Metas de calibração** (`npm run calibrate:matches`, 10.000 jogos): ~2,6 gols/jogo; mandante ~45% V,
  ~27% E; diferença de overall +5 → ~60% vitória, +10 → ~75%, +15 → ~85%; 0×0 ~7–9%; placares ≥ 5 gols raros.
- Desempenho alvo: < 0,5 ms por partida instantânea → rodada mundial (~120 jogos) bem abaixo de 1 s.

## 6. Mundo e dados

**Ligas jogáveis (completas)**: Brasileirão (20), Premier League (20), La Liga (20), Liga Portugal (18),
Ligue 1 (18), Serie A (20), Bundesliga (18). ≈ 134 clubes.

**2ª divisões "leves"**: cada país tem uma 2ª divisão com elencos gerados, cujos jogos usam um modelo rápido
de placar (sem eventos). Permite acesso/descenso (3 sobem/3 descem; 2 em ligas de 18). Toggle para desligar.

**Clubes de apoio (sem liga simulada)**: Europa (Ajax, PSV, Feyenoord, Celtic, Rangers, Galatasaray,
Fenerbahçe, Club Brugge, Salzburg, Shakhtar…), América do Sul (Boca, River, Racing, Peñarol, Nacional,
Atlético Nacional, Colo-Colo, Olimpia, LDU, Independiente del Valle…), outros continentes para o Mundial
(Al Hilal, Al Ahly, Monterrey, América, Seattle, Urawa, Auckland…). Têm elenco, treinam e negociam como os
demais; vagas continentais deles são sorteadas por reputação. Liga Argentina completa e Eredivisie/MLS/Saudi
são "extras se der".

**Competições**: Champions (fase de liga suíça 36 → playoffs 9º–24º → oitavas…final; alternativa grupos+mata-mata
em config), Europa League (extra), Libertadores (8 grupos de 4 → mata-mata ida/volta, final única),
Sul-Americana, Mundial (padrão anual com 8 times; formato 32 a cada 4 anos em config), Copa do Brasil,
FA Cup, Copa da Liga, Copa del Rey (+ copas de PT/FR/IT/DE pelo mesmo módulo genérico), Supercopas (extra).
Vagas continentais por posição na liga e campeões de copa, recalculadas a cada temporada.

**Arquivos em `/data`** (validados por `npm run data:check`):
```
data/leagues.json            ligas, nº de times, vagas continentais, premiação, TV
data/competitions.json       formatos das copas/continentais
data/clubs/<pais>.json       clubes: nome, cores, CrestSpec, reputação, estádio, manager fictício,
                             e jogadores reais conhecidos (nome, idade, nac, posições, ata, def, potencial)
data/names/<nacionalidade>.json   pools de nomes/sobrenomes para geração procedural
```
Jogadores reais com overalls plausíveis (craques 85–95, titulares 75–85, reservas 60–72) até onde vai meu
conhecimento (elencos aprox. 2025/26 — **não serão exatos**); o gerador completa cada clube até 22–26
jogadores com posições equilibradas e qualidade coerente com a reputação do clube.

**Escudos**: `CrestSpec {shape, pattern (listras verticais, faixas, metade, faixa diagonal, cruz, liso),
colors[3], initials}` → renderizado em SVG. Campo opcional `crestImage` no JSON para trocar por imagem própria.
**Avatares** de managers/staff: SVG procedural com semente (rosto, cabelo, óculos, barba).

## 7. Jogador, treino e economia

- **Valor** = f(overall, idade, potencial, posição, liga) — fórmula fechada, não depende de "mercado", portanto
  **sem inflação**. Escala parecida com os prints: overall 80 (24 anos) ≈ 10M; 90 ≈ 45M; 70 ≈ 2M; 60 ≈ 0,5M
  (`10M · e^(0,15·(ovr−80))` × fatores de idade/potencial). Salário anual ≈ 8–12% do valor.
- **Treino**: cada professor (Ata, Mei, Zag, Gol; Laterais desbloqueia no nível 5; Universal com 25 créditos)
  treina 1 jogador por ciclo. Ao fim do ciclo, sorteio com chance
  `p = base(idade) × gap(potencial − atual) × moral × centroDeTreino × (1 − penalidade de overall alto)`;
  sucesso = +1 no atributo do setor (meias alternam ATA/DEF). Jovens com potencial alto ≈ 80–95%; 30+ caem
  para 20–40%. Treino instantâneo custa 1 crédito; Universal dá +15% de chance e treina qualquer posição.
  Mesmas regras para a CPU.
- **Envelhecimento** (fim de temporada): até ~27 tende ao potencial; 28–30 estável; 31+ declínio com
  variância; aposentadoria 33–40 probabilística. **Regens** repõem aposentados, com qualidade guiada pelo nível
  de base do clube e por um **controle global de distribuição** (mantém nº de jogadores 85+ / 80+ por liga
  numa faixa alvo).
- **Finanças**: receitas = TV (por liga) + bilheteria (capacidade × preço × ocupação f(reputação, fase)) +
  patrocínios (fixo por jogo + bônus por objetivo) + premiações; despesas = salários + manutenção do
  estádio/CT. Caixa negativo bloqueia compras; CPU endividada vende.
- **Créditos de treino** (substituem a moeda premium): +1 por vitória, + por objetivo/título/nível, bônus
  diário grátis. Usos: treino instantâneo, destravar Universal, acelerar olheiro. Nada é comprado com dinheiro real.
- **Nível do manager**: XP por vitórias, objetivos e títulos. Desbloqueios: slots de venda (2→4→6), professor
  de laterais, desconto de infraestrutura.
- **Preparação da partida** (Péssimo → Excelente): sobe ao definir tática para o jogo, ver o relatório do
  Analista sobre o adversário, completar treinos no dia, escalar time descansado. Efeito −2%..+3%.

## 8. Mercado e IA da CPU

- **Lista de transferências**: listagens da CPU e minhas; preço pedido = valor × fator (0,8–1,5); tag **SALE**
  quando < 0,9 × valor. Compra da lista = imediata (se houver caixa). Fora da lista: proposta → resposta no
  dia seguinte (aceita/recusa/contraproposta).
- **Resposta a propostas** = f(oferta / valor justo, importância no elenco do vendedor (titular? reposição
  disponível?), caixa do vendedor, dureza do manager, idade). Contraproposta no máximo 2 rodadas.
- **Olheiro**: filtros dos prints; após N dias devolve 8–15 jogadores (listados ou não) e revela o potencial
  com mais precisão (estrelas).
- **IA por clube** (cada dia): escalação ótima por formação (recalcula só quando o elenco muda), escolha de
  formação conforme elenco/personalidade, rotação por CF < 70, respeito a lesão/suspensão; treino priorizando
  jovens de potencial e setores carentes; compra por **necessidade** (setor mais fraco vs média da liga, lesão
  longa de titular, titular velho) dentro de um orçamento = fração do caixa conforme personalidade; venda de
  excedentes/velhos/caixa negativo; aceita ofertas pelo valor. Pode comprar de mim e fazer ofertas pelos
  meus jogadores listados (ou não listados, raramente).
- **Anti-concentração**: limite de elenco (≤ 30), teto de salários proporcional à receita, jogador recusa
  clube muito abaixo do seu nível só se for craque, e clubes ricos têm "saturação" (não compram quem não
  vira titular).
- **Calibração** (`npm run calibrate:world`, 20 temporadas sem humano): campeões por liga/temporada, overall
  médio por liga, caixa médio/mín/máx por clube, nº de transferências, distribuição de idades, nº de 85+ por
  clube (alerta se um clube concentrar demais). Critérios: nenhum erro, nenhum clube com caixa < −X por > 1
  temporada, overall médio por liga em ±3 do inicial, top-3 de overall do mundo não sempre do mesmo clube.

## 9. Carreira, telas e persistência

- **Novo jogo**: escolho liga → clube; nome do manager; seed (aleatória ou digitada); dificuldade (afeta
  dureza da CPU e expectativa da diretoria).
- **Diretoria**: objetivo = posição esperada pela força do elenco na liga (±1) + objetivo de copa; confiança
  0–100 atualizada por resultado vs expectativa; abaixo de 15 → demissão → escolho entre ofertas de clubes
  (geralmente menores) ou qualquer clube vago; o save continua.
- **Telas**: Home, Elenco, Ficha do jogador, Escalação/Táticas (arrastar e soltar com pointer events — funciona
  no toque), Treino, Mercado (5 abas), Competições (tabelas, artilharia, chaves, calendário), Partida ao vivo,
  Diretoria, Estádio, Patrocinadores, Médico, Analista, Sala de imprensa, Advogado (reduz 1 suspensão por
  temporada), Rivais (outros managers, histórico de confrontos), Configurações, Saves.
- **Layout**: landscape-first (barra superior fixa, conteúdo em grid), responsivo de celular deitado a desktop;
  em retrato funciona, mas não é prioridade.
- **i18n**: `t('chave')` com dicionário `pt-BR` (único idioma no início).
- **Saves**: IndexedDB com vários slots `{id, meta (clube, temporada, dia, data real), world comprimido}`;
  autosave após cada avanço; exportar/importar `.json`; `schemaVersion` + migrações.

## 10. Testes

- Unitários (Vitest): RNG determinístico; round-robin (cada par joga 2×, mando alternado); desempates;
  chaveamento mata-mata/agregado/pênaltis; sorteio da fase suíça (8 jogos por time, sem mesmo país);
  calendário sem conflito de datas por clube; treino respeita potencial; valor monotônico em overall;
  negociação; save → load idêntico.
- Integração: mesma seed ⇒ mesma temporada byte a byte; temporada completa sem exceções; benchmark de rodada.
- Scripts de calibração (§5, §8) rodados a cada marco, com saída registrada no README.

## 11. Marcos (ordem do pedido) e o que entrego em cada um

1. **Este documento** + repositório inicial. ← *estamos aqui*
2. Núcleo: modelos, dados JSON + gerador, motor de partida, calendário, ligas; testes; `calibrate:matches`.
3. IA da CPU + economia; `calibrate:world` (20 temporadas) estável.
4. UI base: home, elenco, escalação/táticas, tabelas, partida ao vivo, avançar dia.
5. Treino e Mercado completos.
6. Copas e continentais, Mundial, fim de temporada (idade, regens, prêmios, acesso/descenso).
7. Diretoria, Estádio, Patrocinadores, Médico, Analista, Imprensa, Configurações, saves, PWA.
8. Polimento visual, sons, balanceamento, bugs.

Se algo ficar grande demais, entrego a versão enxuta funcionando e listo o restante no README.

## 12. Decisões registradas

| # | Decisão | Motivo |
|---|---|---|
| D1 | Vite + React + TS + Zustand | stack pedida; Zustand evita boilerplate e funciona fora do React |
| D2 | `World` é JSON puro, mutado in-place pela simulação | desempenho; UI re-renderiza por contador de versão |
| D3 | Dia único na thread principal; lotes no Worker | simples e rápido; evita duplicar estado o tempo todo |
| D4 | Resultado de partida determinístico por fixture | ao vivo = instantâneo, e reprodutível em testes |
| D5 | Atributos ATA/DEF, MÉD = média, overall por posição | igual à lógica observada nos prints |
| D6 | Valor por fórmula fechada | economia sem inflação em 20+ temporadas |
| D7 | Calendário único ago–mai (inclui Brasil) | um só gerador de calendário e janelas |
| D8 | 2ª divisões leves com modelo rápido de placar | acesso/descenso sem dobrar o custo de simulação |
| D9 | Clubes de apoio sem liga para continentais/Mundial | Champions/Libertadores/Mundial completos sem 10 ligas extras |
| D10 | Champions no formato atual (suíço) com alternativa em config | pedido; fallback se o sorteio der problema |
| D11 | Sem marca/arte/personagens do jogo original; avatares e escudos SVG próprios | identidade própria, sem material protegido |
| D12 | Elencos reais aproximados (conhecimento até 2025/26) + preenchimento procedural | não há fonte offline exata; JSON editável corrige |
