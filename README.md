# Manager Sem Espera

Jogo de manager de futebol single-player, offline e sem esperas (PWA, roda 100% no navegador).
Plano completo em [`ARQUITETURA.md`](./ARQUITETURA.md).

## Status

| Marco | O que é | Situação |
|---|---|---|
| 1 | Arquitetura | ✅ |
| 2 | Núcleo: dados, motor de partida, calendário, ligas, testes, calibração | ✅ |
| 3 | IA da CPU + economia (20 temporadas) | ✅ |
| 4 | Interface base: início, elenco, escalação/tática, tabela, partida ao vivo, avançar dia | ✅ |
| 5 | Treino (professores, créditos, universal, centro de treino) e mercado (lista, olheiro, vender, negociações, histórico) | ✅ |
| 6 | Copas nacionais, Champions (fase de liga), Libertadores, Sul-Americana, Mundial de Clubes, prêmios da temporada | ✅ |
| 7 | Diretoria, estádio, patrocinadores, médico, advogado, analista, sala de imprensa, rivais, configurações, nível do manager, vários saves, exportar/importar, PWA offline | ✅ |
| 8 | Polimento visual, sons, balanceamento, bugs | a fazer |

## Como jogar

```bash
npm install
npm run dev        # abre o endereço que aparecer (ex.: http://localhost:5173) no navegador
```

1. **Novo jogo** → escolha a liga e o clube, digite seu nome e toque em **Assumir**.
2. Na tela inicial: **Avançar dia**, **Até minha partida**, **Avançar semana** ou **Simular até o fim da temporada**.
   No dia do seu jogo: **Assistir ao vivo** ou **Resultado instantâneo** (os dois dão o mesmo resultado).
3. **Escalação** (camisa no topo): arraste um jogador para trocar de lugar, ou toque em um e depois em outro.
   Formação, estilo, pressão, linha, batedores e capitão ficam ao lado. **Escalação automática** monta o melhor time.
4. **Ao vivo**: velocidade 1x a 8x, pausa automática no intervalo, até 5 substituições e mudança de tática.
5. **Treino do time**: cada professor (atacantes, meias, defensores, goleiros) treina 1 jogador por dia de jogo, com a
   chance de evoluir na barra. O auxiliar escolhe sozinho até você trocar alguém (dá para religar). **Treino
   instantâneo** gasta 1 crédito. Com 15 créditos você contrata o **treinador universal** (qualquer posição, chance
   maior). O **centro de treino** (pago com o caixa) aumenta a chance de todos.
   Créditos: começa com 10, +1 por vitória, +5 por cumprir o objetivo, +5 pelo título.
6. **Mercado** (💱 no topo): **Lista de transferências** com filtros e ordenação; toque no jogador para **comprar**
   pelo preço da lista ou **fazer proposta** (também por quem não está à venda). A resposta sai quando o dia avança:
   aceita, recusada ou contraproposta. **Olheiro**: escolha filtros e ele volta no dia seguinte (ou na hora por 1
   crédito) com uma lista e o potencial estimado. **Vender jogadores**: até 4 à venda; a CPU faz propostas e você
   aceita, recusa ou pede mais. **Transferências**: histórico do mundo, da sua liga e do seu clube.
   Toda compra paga +10% de comissões. O mercado fica aberto o ano todo.
7. **Competições** (🏆 no topo): **Ligas**, **Copas** (copa de cada país + Copa da Liga inglesa), **Continentais**
   (Champions League, Libertadores, Sul-Americana, Mundial de Clubes) e **Campeões** (seus títulos e o histórico de
   cada temporada com Bola de Ouro, Chuteira de Ouro, Revelação e Time do Ano). Cada copa mostra o mata-mata com
   placares de ida, volta e agregado; a Champions mostra a fase de liga de 36 clubes com as zonas (1º–8º oitavas,
   9º–24º playoffs); a Libertadores mostra os 8 grupos (3º colocado vai para a Sul-Americana).
   Jogos de copa caem no meio da semana; os sorteios de cada fase saem sozinhos quando a fase anterior termina.
   Prêmios em dinheiro por fase e título; título de copa dá +3 créditos e continental +5.
8. **Diretoria** (👔 no menu ou toque no seu avatar): objetivo da temporada (fixado no começo dela), **confiança da
   diretoria** (vitórias sobem, derrotas descem; no fim da temporada o objetivo e os títulos pesam muito), orçamento
   para contratações e o balanço do ano. Se a confiança chegar a zero (com pelo menos 8 jogos da liga) ou ficar abaixo
   de 20% no fim da temporada, você é **demitido** e escolhe entre 4 clubes um pouco menores: o save continua, com
   seus créditos, nível e títulos. **Nível do manager**: XP por vitória (+10), empate (+4), objetivo (+60) e títulos
   (+40 a +80); cada nível dá 2 créditos e a cada 4 níveis abre mais 1 vaga de venda (máximo 7).
9. **Estádio**: capacidade, público e renda por jogo; **preço do ingresso** (−50% a +50%: mais caro rende mais por
   torcedor, mas enche menos) e **ampliação** (+5.000 lugares por obra, até 6 obras; a manutenção sobe junto).
10. **Patrocinadores**: 3 propostas por temporada (valor garantido, por vitória ou por objetivo, contratos de 1 a 3
    temporadas). Sem contrato, entram só patrocínios pontuais (85% do normal).
11. **Médico**: lesionados com tempo de volta, **tratamento intensivo** (2 créditos, corta a lesão pela metade, uma
    vez por lesão), condição física e risco de lesão de cada um, **fisioterapia** no elenco (1 crédito, +15% de
    condição, uma vez por dia). **Advogado**: uma vez por temporada, anula a suspensão de um jogador.
12. **Analista de dados**: próximo adversário (setores comparados com o seu time, esquema, estilo, forma, jogadores-chave
    e dicas) e os números do seu time. **Sala de imprensa**: notícias com filtros, Time da Rodada da sua liga, rumores
    do mercado e as maiores transferências. **Rivais**: os managers da sua liga e seus confrontos com eles.
13. **Configurações** (⚙️ no menu): treinos por dia (1x, 2x, 3x), duração do olheiro (0 a 3 dias), modo sem esperas,
    dificuldade (quanto a diretoria cobra), lesões liga/desliga, velocidade inicial da partida ao vivo e pausa no
    intervalo. O mercado fica sempre aberto (sem janelas) e o idioma é português.
14. **Saves**: o jogo salva sozinho a cada dia, no próprio navegador. Dá para ter **até 3 jogos**; a tela inicial
    mostra todos (continuar, carregar, exportar, apagar). **Exportar** baixa um arquivo `.json` (também nas
    Configurações); **Importar save** na tela inicial abre um arquivo exportado.
15. **Instalar como app** (PWA): abra o jogo no navegador do celular (Chrome: menu ⋮ → "Instalar app" ou "Adicionar à
    tela inicial"; iPhone/Safari: compartilhar → "Adicionar à Tela de Início"). Depois da primeira visita o jogo abre
    **sem internet**.

Feito para celular deitado (paisagem), também funciona no computador.

Para jogar no celular, o jogo precisa estar publicado num endereço (por exemplo GitHub Pages, Netlify ou Vercel,
com a pasta `dist/` gerada por `npm run build`); a versão final usa caminhos relativos e funciona em subpasta.

**Ficou para depois (versão enxuta do marco 7):** só o humano pode ser demitido (técnicos da CPU não trocam de
clube); propostas de emprego só aparecem quando você é demitido; o idioma é só português; a pausa do jogo enquanto
você escolhe um novo clube vale para os botões de avançar (o jogo não avança até você escolher).

**Ficou para depois (versão enxuta do marco 6):** não há acesso e descenso (as ligas são fixas, sem 2ª divisão);
não há Europa League, Conference League nem Supercopas; os 3 convidados do Mundial (Al-Hilal, Monterrey e Al Ahly)
têm elencos gerados; confrontos empatados no agregado vão direto para os pênaltis (sem prorrogação no jogo de volta
e sem gol fora de casa).

## Instalar e rodar

Precisa do [Node.js](https://nodejs.org) 20 ou mais novo.

```bash
npm install
npm test                      # testes automáticos
npm run sim:season            # cria o mundo e simula uma temporada inteira das 7 ligas
npm run calibrate:matches     # 10.000 partidas: distribuição de placares e vitórias por diferença de overall
npm run calibrate:world       # 20 temporadas seguidas só com a CPU: campeões, caixa, talentos, transferências
npm run data:check            # confere a planilha e os arquivos de /data
npm run dev                   # abre o jogo no navegador
npm run build                 # gera a versão final em dist/
```

## Editar os dados

Tudo fica em `data/`:

- **`fonte/elencos.csv`**: os elencos (Liga, Time, Confianca, Jogador, Idade, Nacionalidade, Posicao, ATA, DEF, MED).
  Abra no Excel ou no Google Planilhas, edite e salve como **CSV (UTF-8)** com o mesmo nome. A planilha original
  está em `fonte/elencos-original.xlsx`. O overall de um jogador é a coluna da posição dele:
  PD/PE/AT → ATA, GL/ZC/ZD/ZE → DEF, VOL/MC/MEI → MED.
- **`escala.json`**: curva que reduz os overalls da planilha ao criar o jogo (hoje 97 → 92, 90 → 87, 80 → 78,
  70 → 69). Para usar os números da planilha sem mudança, troque `pontos` por `[[0,0],[99,99]]`.
- **`clubes.json`**: sigla, cores, padrão do escudo, reputação, estádio e capacidade de cada clube.
  Um time novo na planilha precisa de uma entrada aqui.
- **`ligas.json`**: ligas, critérios de desempate e receita de TV.
- **`paises.json`** e **`nomes.json`**: bandeiras e nomes usados para gerar jogadores e managers.

Depois de editar, rode `npm run data:check`. As mudanças valem para **novas carreiras**.

## Calibração do motor (10.000 partidas)

Resultado atual de `npm run calibrate:matches`:

- 2,57 gols por jogo, 0×0 em 7,9% dos jogos
- mandante 48% · empate 22% · visitante 30%
- time 5 pontos de overall melhor vence 56%; 10 pontos, 73%; 15 pontos, 87%
- por jogo: 24 finalizações, 9 no alvo, 11 escanteios, 22 faltas, 3,4 amarelos, 0,16 vermelho, 0,24 pênalti
- cerca de 0,5 ms por partida; uma temporada inteira das 7 ligas (2.438 jogos) em cerca de 2 s

## Calibração do mundo (20 temporadas, só CPU)

Resultado atual de `npm run calibrate:world` (seed 2026), já com copas, continentais e seus prêmios em dinheiro.
A CPU treina, compra, vende, troca de formação e renova o elenco com jovens; o mercado fica aberto o ano todo.

- roda 20 temporadas sem erro, cerca de 3 s por temporada (4 s na primeira); testado também com a seed 7
- jogadores 80+: 364 no início, pico de ~610 na 5ª temporada e ~385 no fim;
  jogadores 85+: 57 no início, pico de ~120 e ~76 no fim
- overall médio das ligas sobe até ~2–3 pontos nas temporadas do meio e volta para perto do inicial (Inglaterra 79,0 no início, pico 81,3, 79,3 na temporada 20; Alemanha 75,9 → 77,9)
- caixa médio por clube: 13,6M no início, ~74M depois de 20 anos; o maior chega a ~680M num pico e fica perto de 500M no fim;
  nenhum clube no vermelho em 19 das 20 temporadas
- de ~880 transferências por temporada no começo até ~1.600–2.000 depois; idades: 22% até 20 anos, 32% de 25 a 29, 3% com 34+
- campeões variam: Serie A com 8 campeões diferentes, La Liga com 7, Brasileirão com 9; o Manchester City domina a Inglaterra
- continentais: Champions com 9 campeões diferentes em 20 anos, Libertadores com 9, Sul-Americana com 12

## Estrutura

```
data/          dados editáveis (ver acima)
src/sim/       simulação pura em TypeScript (sem React): roda no navegador e no Node
src/ui/        interface React (telas, componentes, estado, save no IndexedDB)
scripts/       calibração e utilitários (rodam com tsx)
tests/         testes (Vitest)
```
