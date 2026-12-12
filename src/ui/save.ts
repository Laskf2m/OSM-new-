// Saves no IndexedDB. Por enquanto: um slot automático (salvo após cada avanço).
// Vários slots e exportar/importar .json chegam no marco 7.
import { openDB, type IDBPDatabase } from 'idb';
import type { World } from '../sim/types';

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

export function metaOf(world: World, id = 'auto'): SaveMeta {
  const club = world.humanClubId ? world.clubs[world.humanClubId] : null;
  const mgr = club ? world.managers[club.managerId] : null;
  const gd = world.calendar[Math.min(world.day, world.calendar.length - 1)];
  return {
    id, clubName: club?.name ?? '—', managerName: mgr?.name ?? '—', season: world.season, day: world.day,
    date: gd?.date ?? '', savedAt: Date.now(),
  };
}

export async function saveWorld(world: World, id = 'auto'): Promise<void> {
  const row: SaveRow = { ...metaOf(world, id), json: JSON.stringify(world) };
  await (await db()).put('saves', row);
}

export async function loadWorld(id = 'auto'): Promise<World | null> {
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
