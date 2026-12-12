// Formato dos arquivos de /data, já carregados (no navegador via import do Vite,
// no Node via fs — ver scripts/node-data.ts).

export interface RawLeague {
  id: string;
  nome: string;
  nomeNaPlanilha: string;
  pais?: string;
  desempate?: string[];
  tv: number;
  nivel: number;
  /** nome da copa nacional (mata-mata) */
  copa?: string;
  /** segunda copa nacional (ex.: Copa da Liga inglesa) */
  copaDaLiga?: string;
  vagasChampions?: number;
  vagasLibertadores?: number;
  vagasSulamericana?: number;
  /** grupo de apoio que joga a Libertadores */
  libertadores?: boolean;
  /** grupo de apoio: clubes sem planilha (elenco gerado) */
  clubes?: string[];
}

export interface RawClubMeta {
  sigla: string;
  cores: [string, string];
  padrao: string;
  rep: number;
  cap: number;
  estadio: string;
  pais?: string;
  imagemEscudo?: string;
}

export interface RawData {
  /** conteúdo de data/fonte/elencos.csv */
  elencosCsv: string;
  ligas: { ligas: RawLeague[]; apoio: RawLeague[] };
  clubes: Record<string, RawClubMeta | string>;
  paises: Record<string, { iso: string; nomes: string } | string>;
  nomes: Record<string, { nomes: string[]; sobrenomes: string[] } | string>;
  escala: { pontos: [number, number][]; potencialMaximo: number; reforcoBaixaConfianca?: number };
}

export interface CsvPlayerRow {
  liga: string;
  time: string;
  confianca: string;
  nome: string;
  idade: number;
  nacionalidade: string;
  pos: string;
  ata: number;
  def: number;
  med: number;
}

/** lê o CSV da planilha (separador vírgula ou ponto e vírgula, com ou sem BOM) */
export function parseElencosCsv(csv: string): CsvPlayerRow[] {
  const text = csv.replace(/^﻿/, '');
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) return [];
  const sep = lines[0].includes(';') && !lines[0].includes(',') ? ';' : ',';
  const header = lines[0].split(sep).map((h) => h.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const col = (name: string) => header.indexOf(name);
  const idx = {
    liga: col('liga'), time: col('time'), conf: col('confianca'), nome: col('jogador'), idade: col('idade'),
    nac: col('nacionalidade'), pos: col('posicao'), ata: col('ata'), def: col('def'), med: col('med'),
  };
  for (const [k, v] of Object.entries(idx)) {
    if (v < 0 && k !== 'conf') throw new Error(`elencos.csv: coluna "${k}" não encontrada`);
  }
  const rows: CsvPlayerRow[] = [];
  for (let i = 1; i < lines.length; i++) {
    const c = lines[i].split(sep).map((x) => x.trim());
    if (!c[idx.time] || !c[idx.nome]) continue;
    rows.push({
      liga: c[idx.liga],
      time: c[idx.time],
      confianca: idx.conf >= 0 ? c[idx.conf] : 'media',
      nome: c[idx.nome],
      idade: Number(c[idx.idade]) || 25,
      nacionalidade: c[idx.nac] || '',
      pos: c[idx.pos].toUpperCase(),
      ata: Number(c[idx.ata]) || 0,
      def: Number(c[idx.def]) || 0,
      med: Number(c[idx.med]) || 0,
    });
  }
  return rows;
}
