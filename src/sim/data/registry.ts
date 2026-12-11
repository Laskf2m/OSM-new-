// Nomes e países ficam registrados em memória (não vão no save) para gerar jogadores novos
// durante o jogo (regens, agentes livres). createWorld() registra automaticamente; ao carregar
// um save, o app chama registerNameData() com os arquivos de /data.
import type { CountryInfo, NamePools } from './generate';

let pools: NamePools = { en: { nomes: ['John'], sobrenomes: ['Smith'] } };
let countries: CountryInfo = {};

export function registerNameData(p: NamePools, c: CountryInfo): void {
  pools = p;
  countries = c;
}

export function namePools(): NamePools {
  return pools;
}

export function nameGroupOf(nationality: string): string {
  return countries[nationality]?.nomes ?? 'en';
}

export function countryList(): string[] {
  return Object.keys(countries);
}
