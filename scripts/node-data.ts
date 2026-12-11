// Carrega os arquivos de /data no Node (scripts e testes).
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { RawData } from '../src/sim/data/raw';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'data');
const json = (f: string) => JSON.parse(readFileSync(join(root, f), 'utf8'));

export function loadRawData(): RawData {
  return {
    elencosCsv: readFileSync(join(root, 'fonte', 'elencos.csv'), 'utf8'),
    ligas: json('ligas.json'),
    clubes: json('clubes.json'),
    paises: json('paises.json'),
    nomes: json('nomes.json'),
    escala: json('escala.json'),
  };
}
