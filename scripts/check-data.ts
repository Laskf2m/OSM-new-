// Confere os arquivos de /data e aponta problemas antes de jogar.
// Uso: npm run data:check
import { loadRawData } from './node-data';
import { parseElencosCsv } from '../src/sim/data/raw';
import { POSITIONS } from '../src/sim/team/formations';
import { createWorld } from '../src/sim/data/build';

const raw = loadRawData();
const rows = parseElencosCsv(raw.elencosCsv);
const problems: string[] = [];
const warn: string[] = [];
const sheets = new Set([...raw.ligas.ligas, ...raw.ligas.apoio].map((l) => l.nomeNaPlanilha));
const clubs = raw.clubes as Record<string, unknown>;
const countries = raw.paises as Record<string, unknown>;

rows.forEach((r, i) => {
  const line = i + 2;
  if (!sheets.has(r.liga)) problems.push(`linha ${line}: liga "${r.liga}" não existe em ligas.json`);
  if (!clubs[r.time]) problems.push(`linha ${line}: time "${r.time}" não está em clubes.json`);
  if (!POSITIONS.includes(r.pos as never)) warn.push(`linha ${line}: posição "${r.pos}" desconhecida (${r.nome}) — será convertida`);
  if (!countries[r.nacionalidade]) warn.push(`linha ${line}: nacionalidade "${r.nacionalidade}" não está em paises.json (${r.nome}) — usarei o país do clube`);
  for (const k of ['ata', 'def', 'med'] as const) if (r[k] < 1 || r[k] > 99) problems.push(`linha ${line}: ${k.toUpperCase()} fora de 1–99 (${r.nome})`);
  if (r.idade < 15 || r.idade > 47) warn.push(`linha ${line}: idade estranha ${r.idade} (${r.nome})`);
});

const perTeam = new Map<string, number>();
for (const r of rows) perTeam.set(r.time, (perTeam.get(r.time) ?? 0) + 1);
for (const [t, n] of perTeam) if (n < 11) warn.push(`${t}: só ${n} jogadores na planilha (o resto será gerado)`);

for (const l of raw.ligas.ligas) {
  const n = new Set(rows.filter((r) => r.liga === l.nomeNaPlanilha).map((r) => r.time)).size;
  if (n % 2 !== 0) problems.push(`${l.nome}: número ímpar de times (${n})`);
}

if (problems.length === 0) {
  const w = createWorld(raw, { seed: 1 });
  console.log(`OK: ${rows.length} jogadores na planilha, ${Object.keys(w.clubs).length} clubes, ${Object.keys(w.players).length} jogadores no mundo (com gerados).`);
}
if (warn.length) console.log(`\nAvisos (${warn.length}):\n  ` + warn.join('\n  '));
if (problems.length) {
  console.error(`\nProblemas (${problems.length}):\n  ` + problems.join('\n  '));
  process.exit(1);
}
