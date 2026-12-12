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

**Modelo de atributos (corrigido com a planilha do usuário):** cada jogador tem três atributos independentes,
**ATA, DEF e MÉD** (MÉD = meio-campo). O overall da carta é o atributo da posição: PD/PE/AT → ATA;
GL/ZC/ZD/ZE → DEF; VOL/MC/MEI → MÉD. (Nos prints, para atacantes e zagueiros, MÉD parece a média de ATA e DEF,
mas isso é coincidência dos valores secundários; nos meias a MÉD é a nota principal, ex.: Rice 51/84/92.)

**Identidade própria:** sem nome, logo, mascote, personagens ou arte do OSM. Mantenho a organização de telas
típica do gênero e uma paleta parecida (azul-marinho, dourado, ciano, botões verdes), mas com layout, avatares
(SVG procedurais) e escudos (SVG gerados) próprios.

---

## 1. Stack (decidido)

- **Vite + React 19 + TypeScript** (strict). Estado da UI com **Zustand** (leve, funciona fora do React).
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
  /worker                 (não usado: ver D18; lotes rodam na thread principal em fatias)
  /persist                saves (IndexedDB), export/import .json, migrações de schema (hoje: src/ui/save.ts)
  /ui                     React: screens/, components/, i18n/, theme/, audio/
/scripts                  calibrate-matches.ts, simulate-seasons.ts, check-data.ts
/tests                    vitest
```

## 3. Modelos de dados (resumo)

```ts
type Pos = 'GL'|'ZC'|'ZD'|'ZE'|'VOL'|'MC'|'MEI'|'PD'|'PE'|'AT';   // ZD/ZE = laterais
type Sector = 'GOL'|'DEF'|'MEI'|'ATA';

Player {
  id, name, shortName, age, birthDay, nationality, positions: Pos[],   // 1ª = principal
  ata, def, med,            // 1..99, independentes; overall = atributo da posição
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
  calendário real brasileiro fica como possível toggle futuro). **Mercado aberto o ano todo, sem janelas de
  transferência** (pedido do usuário).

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
Ligue 1 (18), Serie A (20), Bundesliga (18) = 134 clubes, com os elencos da planilha enviada pelo usuário
(`data/fonte/elencos.csv`, 2.580 jogadores), completados até 24+ por clube com jogadores gerados (≈ 4.200 no total).

**2ª divisões "leves"**: cada país tem uma 2ª divisão com elencos gerados, cujos jogos usam um modelo rápido
de placar (sem eventos). Permite acesso/descenso (3 sobem/3 descem; 2 em ligas de 18). Toggle para desligar.

**Clubes de apoio (sem liga simulada)**: os 26 clubes sul-americanos não brasileiros da Libertadores 2026
(planilha). Com os 6 brasileiros mais bem colocados formam os 32 da fase de grupos. A Champions usa só clubes das
6 ligas europeias do jogo (são 94, sobra para 36). Para Sul-Americana e Mundial (clubes de outros continentes)
entram clubes extras com elenco gerado (marco 6). Têm elenco, treinam e negociam como os demais.

**Competições**: Champions (fase de liga suíça 36 → playoffs 9º–24º → oitavas…final; alternativa grupos+mata-mata
em config), Europa League (extra), Libertadores (8 grupos de 4 → mata-mata ida/volta, final única),
Sul-Americana, Mundial (padrão anual com 8 times; formato 32 a cada 4 anos em config), Copa do Brasil,
FA Cup, Copa da Liga, Copa del Rey (+ copas de PT/FR/IT/DE pelo mesmo módulo genérico), Supercopas (extra).
Vagas continentais por posição na liga e campeões de copa, recalculadas a cada temporada.

**Arquivos em `/data`** (validados por `npm run data:check`):
```
data/fonte/elencos.csv       ELENCOS (planilha do usuário): Liga, Time, Confianca, Jogador, Idade, Nacionalidade,
                             Posicao, ATA, DEF, MED. Editável no Excel/Google Planilhas (salvar como CSV).
data/fonte/elencos-original.xlsx   a planilha original, para referência
data/escala.json             curva aplicada a ATA/DEF/MÉD da planilha (97→92, 90→87, 80→78, 70→69)
data/ligas.json              ligas, critérios de desempate, TV, nível
data/clubes.json             por clube: sigla, cores, padrão do escudo, reputação, estádio, capacidade
data/paises.json             nacionalidade → código da bandeira e grupo de nomes
data/nomes.json              nomes e sobrenomes por grupo, para jogadores e managers gerados
```
A planilha é lida direto ao criar um jogo novo (não há etapa de conversão): editar a planilha e iniciar uma
nova carreira já usa os dados novos. O gerador completa cada clube até 24+ jogadores (mínimo por posição:
3 GL, 4 ZC, 2 ZD, 2 ZE, 2 VOL, 3 MC, 2 MEI, 2 PD, 2 PE, 3 AT) com qualidade próxima à do elenco.

**Escudos**: `CrestSpec {shape, pattern (listras verticais, faixas, metade, faixa diagonal, cruz, liso),
colors[3], initials}` → renderizado em SVG. Campo opcional `crestImage` no JSON para trocar por imagem própria.
**Avatares** de managers/staff: SVG procedural com semente (rosto, cabelo, óculos, barba).

## 7. Jogador, treino e economia

- **Valor** = f(overall, idade, potencial, posição) — fórmula fechada, não depende de "mercado", portanto
  **sem inflação**. Overall 80 (24 anos) ≈ 10M; 90 ≈ 55M; 70 ≈ 2M (`10M · e^(0,17·(ovr−80))` × fatores de
  idade/potencial; goleiro × 0,75). Salário anual = 20% do valor.
- **Treino**: cada professor (Ata, Mei, Zag, Gol, como no print; Universal com 25 créditos)
  treina 1 jogador por ciclo. Ao fim do ciclo, sorteio com chance
  `p = base(idade) × gap(potencial − atual) × moral × centroDeTreino × (1 − penalidade de overall alto)`;
  sucesso = +1 no atributo do setor (meias alternam ATA/DEF). Jovens com potencial alto ≈ 80–95%; 30+ caem
  para 20–40%. Treino instantâneo custa 1 crédito; Universal dá +15% de chance e treina qualquer posição.
  Mesmas regras para a CPU.
- **Envelhecimento** (fim de temporada): até ~27 tende ao potencial; 28–30 estável; 31+ declínio com
  variância; aposentadoria 33–40 probabilística. **Regens** repõem aposentados, com qualidade guiada pelo nível
  de base do clube e por um **controle global de distribuição** (mantém nº de jogadores 85+ / 80+ por liga
  numa faixa alvo).
- **Finanças**: receitas = TV + patrocínio (∝ peso da liga × reputação⁵, pagos dia a dia) + bilheteria
  (capacidade × ocupação × preço, por jogo em casa) + premiação por posição; despesas = salários + manutenção
  do estádio/CT. Caixa negativo bloqueia compras; CPU endividada vende (venda forçada a ~0,9 × valor).
- **Freios contra inflação** (calibrados em 20 temporadas): comprador paga +10% de comissões; CPU com caixa
  acima da receita investe em CT/estádio; no fim da temporada a diretoria da CPU gasta 50% do que passar de
  1,2 × a receita anual; teto de salários = 72% da receita.
- **Controle de talentos** (`season/talent.ts`): toda semana compara o nº de jogadores 80+ e 85+ do mundo com
  o do início. Se há demais, quem já é 76+ (e mais ainda 83+) evolui mais devagar — o limite de evolução da
  temporada encolhe e a chance cai; se faltam, acelera. Age na hora, então não oscila (um controle pelo
  potencial dos regens foi testado e oscilava, porque só faz efeito anos depois). Regens: potencial ≈ nível
  do clube − 3 (±2 de correção leve).
- **Ritmo de evolução**: o potencial é alcançado em alguns anos. Limite por treino na temporada: 4 (≤20 anos),
  3 (≤23), 2 (≤27), 1 (28+); mais o desenvolvimento natural da virada de temporada.
- **Clubes de apoio** (sul-americanos sem liga): até existirem os continentais (marco 6), recebem a
  bilheteria esperada em parcelas diárias. Rede de segurança: dívida da CPU limitada a 1 receita anual.
- **Créditos de treino** (substituem a moeda premium): +1 por vitória, + por objetivo/título/nível, bônus
  diário grátis. Usos: treino instantâneo, destravar Universal, acelerar olheiro. Nada é comprado com dinheiro real.
- **Nível do manager**: XP por vitórias, objetivos e títulos. Desbloqueios: slots de venda (2→4→6), slot extra no olheiro, desconto de infraestrutura.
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
- **Anti-concentração**: limite de elenco (≤ 30), teto de salários proporcional à receita, craque recusa
  clube muito menor, e jogador 80+ recusa ir para onde seria reserva (o setor já tem titulares tão bons
  quanto ele).
- **Calibração** (`npm run calibrate:world`, 20 temporadas sem humano): campeões por liga/temporada, overall
  médio por liga, caixa médio/mín/máx por clube, nº de transferências, distribuição de idades, nº de 85+ por
  clube (alerta se um clube concentrar demais). Critérios: nenhum erro, nenhum clube com caixa < −X por > 1
  temporada, overall médio por liga em ±3 do inicial, top-3 de overall do mundo não sempre do mesmo clube.

## 9. Carreira, telas e persistência

- **Novo jogo**: escolho liga → clube; nome do manager; seed (aleatória ou digitada); dificuldade (afeta
  dureza da CPU e expectativa da diretoria).
- **Diretoria** (implementado no marco 7, ver D39–D41): objetivo = posição esperada pela força do elenco na liga,
  fixado no início da temporada; confiança 0–100 por resultado, distância do objetivo e títulos; com 0 (após 8
  jogos) ou abaixo de 20 no fim da temporada → demissão → escolho entre 4 clubes menores; o save continua.
  A dificuldade das Configurações muda o quanto a confiança sobe e desce.
- **Telas**: Home, Elenco, Ficha do jogador, Escalação/Táticas (arrastar e soltar com pointer events — funciona
  no toque), Treino, Mercado (5 abas), Competições (tabelas, artilharia, chaves, calendário), Partida ao vivo,
  Diretoria, Estádio, Patrocinadores, Médico, Analista, Sala de imprensa, Advogado (reduz 1 suspensão por
  temporada), Rivais (outros managers, histórico de confrontos), Configurações, Saves.
- **Layout**: landscape-first (barra superior fixa, conteúdo em grid), responsivo de celular deitado a desktop;
  em retrato funciona, mas não é prioridade.
- **Idioma**: textos em português direto no código (único idioma; dicionário fica para quando houver outro).
- **Saves**: IndexedDB com até 3 slots `{id, meta (clube, manager, temporada, dia, data), json do mundo}`;
  autosave após cada avanço; exportar/importar `.json` validado; campos novos entram na hora em saves antigos
  (`ensureCareer`, `ensureBoard`).

## 10. Testes

- Unitários (Vitest): RNG determinístico; round-robin (cada par joga 2×, mando alternado); desempates;
  chaveamento mata-mata/agregado/pênaltis; sorteio da fase suíça (8 jogos por time, sem mesmo país);
  calendário sem conflito de datas por clube; treino respeita potencial; valor monotônico em overall;
  negociação; save → load idêntico.
- Integração: mesma seed ⇒ mesma temporada byte a byte; temporada completa sem exceções; benchmark de rodada.
- Scripts de calibração (§5, §8) rodados a cada marco, com saída registrada no README.

## 11. Marcos (ordem do pedido) e o que entrego em cada um

1. **Este documento** + repositório inicial. ✅
2. Núcleo: modelos, dados + gerador, motor de partida, calendário, ligas; testes; `calibrate:matches`. ✅
3. IA da CPU + economia; `calibrate:world` (20 temporadas) estável. ✅
4. UI base: home, elenco, escalação/táticas, tabelas, partida ao vivo, avançar dia. ✅
5. Treino e Mercado completos. ✅
6. Copas e continentais, Mundial, fim de temporada (idade, regens, prêmios). ✅ (acesso/descenso ficou para depois: D29)
7. Diretoria, Estádio, Patrocinadores, Médico, Analista, Imprensa, Configurações, saves, PWA. ✅
8. Polimento visual, sons, balanceamento, bugs.

Se algo ficar grande demais, entrego a versão enxuta funcionando e listo o restante no README.

## 12. Decisões registradas

| # | Decisão | Motivo |
|---|---|---|
| D1 | Vite + React + TS + Zustand | stack pedida; Zustand evita boilerplate e funciona fora do React |
| D2 | `World` é JSON puro, mutado in-place pela simulação | desempenho; UI re-renderiza por contador de versão |
| D3 | Dia único na thread principal; lotes no Worker (substituída pela D18) | simples e rápido; evita duplicar estado o tempo todo |
| D4 | Resultado de partida determinístico por fixture | ao vivo = instantâneo, e reprodutível em testes |
| D5 | Atributos ATA/DEF/MÉD independentes, overall = atributo da posição | igual à planilha e aos prints |
| D6 | Valor por fórmula fechada | economia sem inflação em 20+ temporadas |
| D7 | Calendário único ago–mai (inclui Brasil) | um só gerador de calendário e janelas |
| D8 | 2ª divisões leves com modelo rápido de placar | acesso/descenso sem dobrar o custo de simulação |
| D9 | Clubes de apoio sem liga (os 26 da Libertadores) + extras gerados no marco 6 | continentais completos sem ligas extras |
| D10 | Champions no formato atual (suíço) com alternativa em config | pedido; fallback se o sorteio der problema |
| D11 | Sem marca/arte/personagens do jogo original; avatares e escudos SVG próprios | identidade própria, sem material protegido |
| D12 | Elencos da planilha do usuário (CSV) + preenchimento procedural | fonte editável no Excel |
| D13 | Curva de escala em `data/escala.json` (topo 92: Mbappé, Haaland, Yamal) | pedido do usuário; reversível |
| D14 | Variação de "dia" por time (±4%) e estado do jogo (quem vence recua) no motor | zebras e viradas realistas |
| D15 | Mercado sempre aberto, sem janelas | pedido do usuário |
| D16 | Receita ∝ reputação⁵ + comissão de 10% + gasto da diretoria sobre excedente | caixa estável em 20 temporadas |
| D17 | Clubes de baixa confiança muito abaixo da mediana da liga ganham até +3 | elencos gerados não ficam fracos demais |
| D18 | Lotes (semana, até minha partida, temporada) na thread principal, em fatias com `setTimeout` e overlay de progresso | uma temporada leva ~3 s; o Worker exigiria copiar o mundo (3–4 MB) a cada lote |
| D19 | O auxiliar escolhe os treinados do humano todo dia, até ele escolher na tela de treino (opção religável) | o jogador evolui mesmo sem mexer no treino |
| D20 | Recuperação de condição física no fim do `advanceDay` (e não no começo) | o estado do dia seguinte já é o do jogo: ao vivo e instantâneo partem do mesmo mundo (teste em `tests/ui-helpers.test.ts`) |
| D21 | Bandeiras do pacote `flag-icons` (SVG, MIT) empacotadas no build | funciona offline, sem imagens externas |
| D22 | Um único save automático no IndexedDB até o marco 7 (vários slots e exportação depois) | entrega enxuta |
| D23 | `World.career` (créditos, auxiliar, olheiro, registro de treino), criado por `ensureCareer` (saves antigos ganham na hora) | sem migração de schema |
| D24 | Propostas do humano respondidas no próximo `advanceDay` (na hora no modo sem esperas); compra pelo preço da lista é imediata | "sem esperas", mas com a sensação de negociação |
| D25 | A CPU faz propostas pelos jogadores à venda do humano (chance diária pela relação valor/preço) e, raramente, por outros | vender funciona sem depender da IA de compra |
| D26 | Contraproposta do humano: a CPU responde na hora (aceita até ~10–25% acima, conforme a dureza do manager e o orçamento) | sem ida e volta infinita |
| D27 | Mercado inicial: ao começar a carreira, cada clube da CPU revisa a lista uma vez (~120 jogadores à venda no dia 1) | a lista não começa vazia |
| D28 | Olheiro com RNG próprio (seed + temporada + nº da busca) e potencial mostrado em faixa de 4 pontos | não altera o resto do mundo; o potencial continua oculto |
| D29 | Ligas fixas, sem acesso/descenso nem 2ª divisão (substitui a D8 por enquanto) | entrega enxuta do marco 6; a D8 continua sendo o caminho se for pedido |
| D30 | Vagas por liga em `data/ligas.json` (`vagasChampions`, `vagasLibertadores`, `vagasSulamericana`) e copas por liga (`copa`, `copaDaLiga`); o campeão da Copa do Brasil vai à Libertadores | editável sem mexer no código |
| D31 | Champions: 36 clubes, fase de liga de 8 rodadas (4 potes, sem repetir adversário, evita mesmo país, 4 em casa/4 fora quando possível), playoffs 9º–24º, oitavas a final | formato atual pedido (D10) |
| D32 | Libertadores: 8 grupos de 4 (os 3º vão para a Sul-Americana, que tem 16 clubes: 8 vagas do Brasileirão + 3º dos grupos) | sem fases prévias |
| D33 | Mundial em junho: campeão e vice da Champions e da Libertadores, campeão da Sul-Americana e 3 convidados (Al-Hilal, Monterrey, Al Ahly, clubes de apoio com elenco gerado); mata-mata de 8 em campo neutro | elenco gerado evita dados novos; cabe depois do fim das ligas |
| D34 | Datas das fases reservadas no calendário na criação da temporada (meio de semana); cada fase é sorteada dentro do `advanceDay` quando a anterior termina | sorteio depende de resultados; calendário fixo evita choques (teste: nenhum clube joga 2 vezes no mesmo dia) |
| D35 | Mata-mata em ida e volta com agregado e pênaltis direto no jogo de volta (sem gol fora e sem prorrogação); finais em jogo único e campo neutro | simples e o motor já decide nos pênaltis |
| D36 | Prêmios em dinheiro por fase em `src/sim/competition/prizes.ts` (copas proporcionais ao `dinheiro` da liga) | calibrado com `calibrate:world` (caixa continua estável) |
| D37 | Prêmios individuais (Bola de Ouro, Chuteira de Ouro, Revelação, Time do Ano 4-3-3) calculados no fim da temporada e guardados em `SeasonArchive.awards` | histórico na tela de campeões |
| D38 | Gestão do clube do humano em `src/sim/career/club.ts` (diretoria, demissão, estádio, patrocínio, médico, advogado, xp) e estado em `World.career` (`board`, `sponsor`, `xp`, `level`, `jobs`) | tudo puro e testável (`tests/clube.test.ts`); saves antigos ganham os campos na hora |
| D39 | Objetivo da diretoria fixado no começo da temporada (`board.objective`); `boardObjective` devolve o fixo para o humano | contratar no meio do ano não muda a meta |
| D40 | Confiança 0–100: ±3 por jogo (multiplicada pela dificuldade), penalidade extra se muito abaixo do objetivo, peso grande no fim da temporada; demissão com 0 (após 8 jogos) ou < 20 no fim da temporada | cobrança perceptível sem demitir por uma derrota |
| D41 | Demitido: 4 propostas de clubes com liga e reputação 3 a 25 abaixo; o humano troca de lugar com o técnico do clube escolhido | o save continua e nenhum clube fica sem técnico |
| D42 | Patrocínio do humano: contrato escolhido entre 3 (fixo, por vitória, por objetivo) ou 85% do valor padrão sem contrato; a CPU segue com o valor padrão | escolha com troca de risco sem mexer na economia da CPU (calibração igual) |
| D43 | Preço do ingresso (−5..+5) muda receita por torcedor (±10% por passo) e ocupação (∓7% por passo); ampliação +5.000 lugares por obra | decisão simples com ponto ótimo que depende da reputação |
| D44 | Até 3 saves no IndexedDB (cada jogo no seu slot), exportar/importar `.json` com validação; preferências da interface no localStorage | pedido da especificação |
| D45 | PWA com manifest, ícones próprios e service worker gerado no build (plugin em `vite.config.ts`) que guarda todos os arquivos; `base: './'` | funciona offline e em qualquer subpasta, sem dependência nova |
| D46 | `?debug` na URL expõe o estado em `window.__mse` (só para testes de navegador) | permite testar a demissão e outros estados raros |
| D47 | Bola parada: 15% das finalizações; batedor sorteado com peso para zagueiros e atacantes, qualidade de cabeceio mistura defesa e ataque; nunca é "chance clara" (`goalBase` 0,284 compensa) | zagueiros marcavam 0% dos gols; agora ~6%, e artilheiros param em 25–41 gols |
| D48 | CPU com 6 ou mais jogadores 85+ não compra outro 85+ | o City ganhava 16 de 20 ligas; agora 5 campeões diferentes na Inglaterra |
| D49 | Sons sintetizados com WebAudio (sem arquivos de áudio), respeitando liga/desliga e volume das preferências | zero bytes a mais no download e funciona offline |
| D50 | Publicação: workflow do GitHub Actions testa, gera e envia `dist/` para a branch `gh-pages` (servida pelo Pages); Netlify Drop como alternativa | o repositório é privado e o Pages grátis exige público, então há uma saída sem GitHub |

