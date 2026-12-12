// Saves no IndexedDB: até MAX_SLOTS jogos, cada um com salvamento automático no seu slot.
// Exportar/importar em .json. Configurações da interface ficam no localStorage.
import { openDB, type IDBPDatabase } from 'idb';
import type { World } from '../sim/types';

export const MAX_SLOTS = 3;

export interface SaveMeta {
  id: string;
  clubName: string;
  managerName: string;
  season: number;
  day: number;
  date: string;
  savedAt: number;
}

interface SaveRow extends SaveMeta {
  json: string;
}

let dbp: Promise<IDBPDatabase> | null = null;
function db() {
  dbp ??= openDB('manager-sem-espera', 1, {
    upgrade(d) {
      d.createObjectStore('saves', { keyPath: 'id' });
    },
  });
  return dbp;
}

export function metaOf(world: World, id: string): SaveMeta {
  const club = world.humanClubId ? world.clubs[world.humanClubId] : null;
  const mgr = club ? world.managers[club.managerId] : null;
  const gd = world.calendar[Math.min(world.day, world.calendar.length - 1)];
  return {
    id, clubName: club?.name ?? '—', managerName: mgr?.name ?? '—', season: world.season, day: world.day,
    date: gd?.date ?? '', savedAt: Date.now(),
  };
}

export async function saveWorld(world: World, id: string): Promise<void> {
  const row: SaveRow = { ...metaOf(world, id), json: JSON.stringify(world) };
  await (await db()).put('saves', row);
}

export async function loadWorld(id: string): Promise<World | null> {
  const row = (await (await db()).get('saves', id)) as SaveRow | undefined;
  return row ? (JSON.parse(row.json) as World) : null;
}

export async function listSaves(): Promise<SaveMeta[]> {
  const rows = (await (await db()).getAll('saves')) as SaveRow[];
  return rows.map(({ json: _json, ...meta }) => meta).sort((a, b) => b.savedAt - a.savedAt);
}

export async function deleteSave(id: string): Promise<void> {
  await (await db()).delete('saves', id);
}

/** id livre para um jogo novo (null se os slots estão cheios) */
export async function freeSlotId(): Promise<string | null> {
  const used = await listSaves();
  if (used.length >= MAX_SLOTS) return null;
  return `jogo-${Date.now().toString(36)}`;
}

// ---------- exportar / importar ----------

export function exportFileName(world: World): string {
  const m = metaOf(world, 'x');
  const club = m.clubName.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase();
  return `manager-sem-espera-${club}-${m.season}.json`;
}

export function downloadWorld(world: World): void {
  const blob = new Blob([JSON.stringify(world)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = exportFileName(world);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** valida um save importado; devolve o mundo ou uma mensagem de erro */
export function parseWorld(text: string): World | string {
  let w: unknown;
  try {
    w = JSON.parse(text);
  } catch {
    return 'O arquivo não é um JSON válido.';
  }
  const o = w as Partial<World>;
  if (!o || typeof o !== 'object' || typeof o.schemaVersion !== 'number' || !o.clubs || !o.players || !Array.isArray(o.calendar) || !o.competitions) {
    return 'Este arquivo não parece ser um save do Manager Sem Espera.';
  }
  if (!o.humanClubId || !o.clubs[o.humanClubId]) return 'O save não tem um clube do jogador.';
  return o as World;
}

// ---------- preferências da interface ----------

export interface UiPrefs {
  /** velocidade padrão da partida ao vivo (índice de SPEEDS) */
  liveSpeed: number;
  /** pausar no intervalo */
  pauseAtHalf: boolean;
  /** efeitos sonoros */
  sound: boolean;
  /** volume 0..1 */
  volume: number;
}

const PREFS_KEY = 'mse-prefs';
const DEFAULT_PREFS: UiPrefs = { liveSpeed: 1, pauseAtHalf: true, sound: true, volume: 0.7 };

export function loadPrefs(): UiPrefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(p: UiPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(p));
  } catch {
    /* sem localStorage: ignora */
  }
}
