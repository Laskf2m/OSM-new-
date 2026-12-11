import type { Attr, FormationId, Pos, Sector } from '../types';

export const POSITIONS: Pos[] = ['GL', 'ZD', 'ZC', 'ZE', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'AT'];

export const SECTOR_OF: Record<Pos, Sector> = {
  GL: 'GOL', ZC: 'DEF', ZD: 'DEF', ZE: 'DEF',
  VOL: 'MEI', MC: 'MEI', MEI: 'MEI',
  PD: 'ATA', PE: 'ATA', AT: 'ATA',
};

/** atributo que define o overall numa posição */
export const ATTR_OF: Record<Pos, Attr> = {
  GL: 'def', ZC: 'def', ZD: 'def', ZE: 'def',
  VOL: 'med', MC: 'med', MEI: 'med',
  PD: 'ata', PE: 'ata', AT: 'ata',
};

const FAMILY: Record<Pos, Partial<Record<Pos, number>>> = {
  GL: {},
  ZC: { ZD: 0.93, ZE: 0.93, VOL: 0.92 },
  ZD: { ZE: 0.96, ZC: 0.94, PD: 0.9 },
  ZE: { ZD: 0.96, ZC: 0.94, PE: 0.9 },
  VOL: { MC: 0.98, MEI: 0.92, ZC: 0.92 },
  MC: { VOL: 0.98, MEI: 0.98 },
  MEI: { MC: 0.98, VOL: 0.92, PD: 0.93, PE: 0.93, AT: 0.92 },
  PD: { PE: 0.97, AT: 0.95, MEI: 0.92 },
  PE: { PD: 0.97, AT: 0.95, MEI: 0.92 },
  AT: { PD: 0.95, PE: 0.95, MEI: 0.92 },
};

/** fator de adaptação de um jogador de posição `natural` atuando em `slot` */
export function familiarity(natural: Pos, slot: Pos): number {
  if (natural === slot) return 1;
  if (natural === 'GL' || slot === 'GL') return 0.4;
  return FAMILY[natural][slot] ?? 0.85;
}

export interface Slot {
  pos: Pos;
  /** coordenadas para desenhar no campinho (0..100); y=0 é o próprio gol */
  x: number;
  y: number;
}

const s = (pos: Pos, x: number, y: number): Slot => ({ pos, x, y });
const BACK4 = [s('GL', 50, 5), s('ZD', 85, 25), s('ZC', 62, 20), s('ZC', 38, 20), s('ZE', 15, 25)];
const BACK3 = [s('GL', 50, 5), s('ZC', 72, 21), s('ZC', 50, 19), s('ZC', 28, 21)];
const BACK5 = [s('GL', 50, 5), s('ZD', 90, 30), s('ZC', 70, 20), s('ZC', 50, 18), s('ZC', 30, 20), s('ZE', 10, 30)];

export const FORMATIONS: Record<FormationId, Slot[]> = {
  '4-4-2': [...BACK4, s('VOL', 50, 40), s('MC', 75, 50), s('MC', 25, 50), s('MEI', 50, 62), s('AT', 62, 82), s('AT', 38, 82)],
  '4-3-3': [...BACK4, s('VOL', 50, 40), s('MC', 68, 52), s('MC', 32, 52), s('PD', 82, 76), s('AT', 50, 84), s('PE', 18, 76)],
  '4-3-3-A': [...BACK4, s('MC', 68, 46), s('MC', 32, 46), s('MEI', 50, 60), s('PD', 82, 78), s('AT', 50, 85), s('PE', 18, 78)],
  '4-2-3-1': [...BACK4, s('VOL', 62, 40), s('VOL', 38, 40), s('MEI', 50, 62), s('PD', 82, 68), s('PE', 18, 68), s('AT', 50, 85)],
  '4-5-1': [...BACK4, s('VOL', 50, 38), s('MC', 70, 50), s('MC', 30, 50), s('MEI', 82, 64), s('MEI', 18, 64), s('AT', 50, 82)],
  '3-5-2': [...BACK3, s('VOL', 50, 38), s('MC', 72, 50), s('MC', 28, 50), s('MEI', 85, 62), s('MEI', 15, 62), s('AT', 62, 82), s('AT', 38, 82)],
  '3-4-3': [...BACK3, s('VOL', 62, 42), s('MC', 38, 42), s('MEI', 85, 56), s('MEI', 15, 56), s('PD', 78, 78), s('AT', 50, 85), s('PE', 22, 78)],
  '5-3-2': [...BACK5, s('VOL', 50, 42), s('MC', 70, 52), s('MC', 30, 52), s('AT', 62, 80), s('AT', 38, 80)],
  '5-4-1': [...BACK5, s('VOL', 60, 42), s('MC', 40, 42), s('MEI', 80, 58), s('MEI', 20, 58), s('AT', 50, 80)],
  '4-2-4': [...BACK4, s('VOL', 62, 44), s('MC', 38, 44), s('PD', 85, 74), s('AT', 62, 84), s('AT', 38, 84), s('PE', 15, 74)],
};

export const FORMATION_IDS = Object.keys(FORMATIONS) as FormationId[];

export function sectorCounts(f: FormationId): Record<Sector, number> {
  const c: Record<Sector, number> = { GOL: 0, DEF: 0, MEI: 0, ATA: 0 };
  for (const sl of FORMATIONS[f]) c[SECTOR_OF[sl.pos]]++;
  return c;
}
