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
| 8 | Polimento: sons, animação de gol, calendário, melhores notas, balanceamento (bola parada, limite de craques), publicação | ✅ |

## Garagem Tycoon (jogo extra)

Jogo de carros para celular em pé, em **um único arquivo**: [`public/garagem/index.html`](./public/garagem/index.html)
(sem bibliotecas, sem build). Começa com uma garagem velha, 2 vagas e R$ 10.000: compre carros usados no
**Mercado** (inspeção revela defeitos escondidos, pechincha de uma tentativa, achados de celeiro), conserte peça
por peça na **Garagem** (faça você mesmo, reparo do mecânico ou restauração completa), venda para
**Compradores** com gostos e orçamentos diferentes, monte a **Coleção** (metas e os 5 lendários) e compre
**Melhorias**. Salva sozinho no aparelho.

- **Jogar:** depois de publicado, `https://laskf2m.github.io/OSM-new-/garagem/`. O deploy do OSM já leva a pasta
  junto (tudo em `public/` vai para o site).
- **Sem internet:** igual ao OSM. Abra o endereço uma vez e instale como app (Chrome: ⋮ → "Instalar app";
  iPhone: Compartilhar → "Adicionar à Tela de Início"). O `sw.js` guarda o jogo no aparelho. O `index.html`
  também funciona aberto direto do arquivo, sem servidor.
- **Atualizar:** depois de mudar o `index.html`, troque a versão em `CACHE` no `public/garagem/sw.js` para os
  aparelhos baixarem a nova.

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
    intervalo, **efeitos sonoros** (liga/desliga e volume). O mercado fica sempre aberto (sem janelas) e o idioma é
    português.
14. **Saves**: o jogo salva sozinho a cada dia, no próprio navegador. Dá para ter **até 3 jogos**; a tela inicial
    mostra todos (continuar, carregar, exportar, apagar). **Exportar** baixa um arquivo `.json` (também nas
    Configurações); **Importar save** na tela inicial abre um arquivo exportado.
15. **Calendário** (📅 no menu, ou toque na data do próximo jogo): todos os jogos do seu clube na temporada, com
    competição, mando (C/F/N), placar e o próximo jogo destacado. Em **Competições → Artilharia** também aparecem as
    **melhores notas** da temporada.
16. **Sons**: apito no início, intervalo e fim, torcida no gol (com "GOL!" na tela), cartão vermelho, som de vitória,
    empate ou derrota e um aviso curto nas mensagens. Os sons são gerados pelo próprio navegador (sem arquivos).
17. **Instalar como app** (PWA): abra o jogo no navegador do celular (Chrome: menu ⋮ → "Instalar app" ou "Adicionar à
    tela inicial"; iPhone/Safari: compartilhar → "Adicionar à Tela de Início"). Depois da primeira visita o jogo abre
    **sem internet**.

Feito para celular deitado (paisagem), também funciona no computador.

## Publicar para jogar no celular

O jogo é um site estático: a pasta `dist/` gerada por `npm run build` funciona em qualquer endereço (usa caminhos
relativos, então também funciona em subpasta).

**GitHub Pages (automático):** o arquivo `.github/workflows/deploy.yml` testa e gera o jogo a cada envio para a
branch `main` e coloca a versão pronta na branch `gh-pages`. Para ligar, uma vez só:

1. O GitHub Pages grátis exige repositório **público**: Settings → General → Danger Zone → Change visibility.
2. Settings → **Pages** → em **Source** escolha **Deploy from a branch**, branch **gh-pages**, pasta **/ (root)**
   (às vezes o GitHub já liga isso sozinho quando a branch `gh-pages` recebe uma atualização).
3. O endereço aparece em Settings → Pages: `https://laskf2m.github.io/OSM-new-/`.

**Sem GitHub Pages:** entre em [app.netlify.com/drop](https://app.netlify.com/drop) e arraste a pasta `dist/`
(se você baixou o `.zip`, descompacte e arraste a pasta). Precisa de um computador; o Netlify dá um endereço na hora, grátis.

No celular, abra o endereço e instale como app (item 17 acima).

**Ficou para depois (marco 8):** música de fundo; narração por voz; temas de cor; estatísticas históricas por
jogador entre temporadas; acesso e descenso. Ideias para versões futuras, se você quiser.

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

- 2,55 gols por jogo, 0×0 em 9,0% dos jogos
- mandante 48% · empate 24% · visitante 29%
- time 5 pontos de overall melhor vence 56%; 10 pontos, 74%; 15 pontos, 83%
- por jogo: 25 finalizações, 9 no alvo, 11 escanteios, 22 faltas, 3,4 amarelos, 0,16 vermelho, 0,26 pênalti
- cerca de 0,4 ms por partida; uma temporada inteira das 7 ligas (2.438 jogos) em cerca de 2 s
- 15% das finalizações são de bola parada (escanteio/falta), com cabeceio de zagueiros: os defensores marcam ~6%
  dos gols; artilheiros das ligas terminam com ~25 a 41 gols

## Calibração do mundo (20 temporadas, só CPU)

Resultado atual de `npm run calibrate:world` (seed 2026), já com copas, continentais e seus prêmios em dinheiro.
A CPU treina, compra, vende, troca de formação e renova o elenco com jovens; o mercado fica aberto o ano todo.

- roda 20 temporadas sem erro, cerca de 3,6 s por temporada; testado também com a seed 7
- jogadores 80+: 364 no início, pico de ~590 e ~345 no fim; jogadores 85+: 57 no início, pico de ~130 e ~50 no fim
- um clube da CPU com 6 jogadores 85+ não compra outro 85+ (evita "supertimes")
- overall médio das ligas volta para perto do inicial (Inglaterra 79,0 no início, 78,0 na temporada 20)
- caixa médio por clube: 13,6M no início, ~76M depois de 20 anos; o maior fica entre 400M e 470M;
  nenhum clube no vermelho em 19 das 20 temporadas
- de ~880 transferências por temporada no começo até ~1.600–2.000 depois; idades: 22% até 20 anos, 32% de 25 a 29, 3% com 34+
- campeões variam: Inglaterra com 5 campeões diferentes (Chelsea 10, City 5, Newcastle 3), Serie A com 7, Brasileirão
  com 8, Portugal dividido (Sporting 8, Benfica 8, Porto 4); Bayern (12) e PSG (13) ainda dominam, como na vida real
- continentais: Champions com 9 campeões diferentes em 20 anos, Libertadores com 9, Sul-Americana com 12

## Estrutura

```
data/          dados editáveis (ver acima)
src/sim/       simulação pura em TypeScript (sem React): roda no navegador e no Node
src/ui/        interface React (telas, componentes, estado, save no IndexedDB)
scripts/       calibração e utilitários (rodam com tsx)
tests/         testes (Vitest)
```
