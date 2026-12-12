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
| 6–8 | Copas e continentais, diretoria/estádio/patrocínio/saves/PWA, polimento | a fazer |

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
7. O jogo salva sozinho a cada dia (um único save, no próprio navegador). **Continuar** na tela inicial retoma.

Feito para celular deitado (paisagem), também funciona no computador.

**O que ainda não está na interface** (próximos marcos): copas nacionais e continentais, diretoria, estádio,
patrocínio, médico, imprensa, configurações (treinos por dia, dias do olheiro, modo sem esperas), vários saves,
exportar save e instalar como app.
Os itens do menu marcados "em breve" são esses.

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

Resultado atual de `npm run calibrate:world` (seed 2026). A CPU treina, compra, vende, troca de formação e
renova o elenco com jovens; o mercado fica aberto o ano todo (sem janelas).

- roda 20 temporadas sem erro, cerca de 3 s por temporada (testado também com a seed 7: mesmo comportamento)
- jogadores 80+: 364 no início, sobem até ~570 nas primeiras temporadas e voltam para ~355 no fim;
  jogadores 85+: 57 no início, pico de ~127 e ~60 no fim
- overall médio das ligas fica a até ~1,5 ponto do inicial (Inglaterra 79,0 no início e 78,0 na temporada 20)
- caixa médio por clube: 11,5M no início, ~62M depois de 20 anos; o maior fica abaixo de 450M;
  poucos clubes no vermelho, nenhum abaixo de −7M
- cerca de 500 transferências por temporada no começo e ~1.100 depois; idades: 23% até 20 anos, 31% de 25 a 29, 3% com 34+
- campeões variam: Premier League com 5 campeões diferentes, Serie A com 7, Brasileirão com 5; o PSG domina a França

## Estrutura

```
data/          dados editáveis (ver acima)
src/sim/       simulação pura em TypeScript (sem React): roda no navegador e no Node
src/ui/        interface React (telas, componentes, estado, save no IndexedDB)
scripts/       calibração e utilitários (rodam com tsx)
tests/         testes (Vitest)
```
