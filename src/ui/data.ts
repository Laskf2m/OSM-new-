// Carrega os arquivos de /data no navegador (empacotados pelo Vite: o jogo funciona offline).
import elencosCsv from '../../data/fonte/elencos.csv?raw';
import ligas from '../../data/ligas.json';
import clubes from '../../data/clubes.json';
import paises from '../../data/paises.json';
import nomes from '../../data/nomes.json';
import escala from '../../data/escala.json';
import type { RawData } from '../sim/data/raw';
import { flagCodes, registerRawData } from '../sim/data/build';

export const rawData: RawData = {
  elencosCsv,
  ligas: ligas as RawData['ligas'],
  clubes: clubes as unknown as RawData['clubes'],
  paises: paises as RawData['paises'],
  nomes: nomes as RawData['nomes'],
  escala: escala as unknown as RawData['escala'],
};

registerRawData(rawData);

/** nacionalidade → código da bandeira */
export const FLAGS = flagCodes(rawData);
