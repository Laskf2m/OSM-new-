# Manager Sem Espera

Jogo de manager de futebol single-player, offline e sem esperas (PWA, roda 100% no navegador).
Plano completo em [`ARQUITETURA.md`](./ARQUITETURA.md).

## Status

| Marco | O que é | Situação |
|---|---|---|
| 1 | Arquitetura | ✅ |
| 2 | Núcleo: dados, motor de partida, calendário, ligas, testes, calibração | ✅ |
| 3 | IA da CPU + economia (20 temporadas) | próximo |
| 4–8 | Interface, treino, mercado, copas, telas extras, polimento | a fazer |

Ainda **não há tela**: por enquanto o jogo roda pelos scripts abaixo.

## Instalar e rodar

Precisa do [Node.js](https://nodejs.org) 20 ou mais novo.

```bash
npm install
npm test                      # testes automáticos
npm run sim:season            # cria o mundo e simula uma temporada inteira das 7 ligas
npm run calibrate:matches     # 10.000 partidas: distribuição de placares e vitórias por diferença de overall
npm run data:check            # confere a planilha e os arquivos de /data
npm run dev                   # (a partir do marco 4) abre o jogo no navegador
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

## Estrutura

```
data/          dados editáveis (ver acima)
src/sim/       simulação pura em TypeScript (sem React): roda no navegador, no Web Worker e no Node
scripts/       calibração e utilitários (rodam com tsx)
tests/         testes (Vitest)
```
