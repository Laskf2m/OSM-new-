// Formatação de números e datas no estilo do jogo (10,8M; 15 ago 2026).
export function money(v: number): string {
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (a >= 1000) return `${sign}${(a / 1000).toFixed(2).replace('.', ',')}B`;
  if (a >= 100) return `${sign}${Math.round(a)}M`;
  if (a >= 1) return `${sign}${a.toFixed(1).replace('.', ',')}M`;
  return `${sign}${Math.round(a * 1000)}K`;
}

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const WEEKDAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function dateLabel(iso: string, withWeekday = false): string {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${withWeekday ? WEEKDAYS[wd] + ', ' : ''}${d} ${MONTHS[m - 1]} ${y}`;
}

export function seasonLabel(season: number): string {
  return `${season}/${String((season + 1) % 100).padStart(2, '0')}`;
}

export function rating(v: number): string {
  return v.toFixed(1).replace('.', ',');
}
