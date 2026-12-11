// Datas da temporada (agosto → maio). Trabalha com strings ISO yyyy-mm-dd em UTC.

export function isoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function parseIso(s: string): Date {
  return new Date(`${s}T12:00:00Z`);
}

export function addDays(s: string, n: number): string {
  const d = parseIso(s);
  d.setUTCDate(d.getUTCDate() + n);
  return isoDate(d);
}

export function daysBetween(a: string, b: string): number {
  return Math.round((parseIso(b).getTime() - parseIso(a).getTime()) / 86400000);
}

/** sábados de 15/ago do ano `season` até 30/mai do ano seguinte */
export function seasonWeekends(season: number): string[] {
  const d = parseIso(`${season}-08-15`);
  while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1);
  const end = parseIso(`${season + 1}-05-30`);
  const out: string[] = [];
  while (d <= end) {
    out.push(isoDate(d));
    d.setUTCDate(d.getUTCDate() + 7);
  }
  return out;
}

/** quartas-feiras da temporada (para copas e competições continentais) */
export function seasonMidweeks(season: number): string[] {
  return seasonWeekends(season).map((s) => addDays(s, 4)).filter((s) => s <= `${season + 1}-05-30`);
}

/** distribui `rounds` rodadas de forma uniforme entre os fins de semana disponíveis */
export function spreadRounds(rounds: number, weekends: string[]): string[] {
  const w = weekends.length;
  if (rounds > w) throw new Error(`Calendário: ${rounds} rodadas não cabem em ${w} fins de semana`);
  const out: string[] = [];
  for (let i = 0; i < rounds; i++) out.push(weekends[Math.floor((i * w) / rounds)]);
  return out;
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

/** "15 ago 2026" */
export function formatDate(s: string): string {
  const d = parseIso(s);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
