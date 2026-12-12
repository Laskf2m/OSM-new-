// Bandeiras (pacote flag-icons, MIT): cada SVG vira um arquivo e só é baixado quando aparece.
import { FLAGS } from '../data';

const urls = import.meta.glob('/node_modules/flag-icons/flags/4x3/*.svg', { query: '?url', import: 'default', eager: true }) as Record<string, string>;
const byIso: Record<string, string> = {};
for (const [path, url] of Object.entries(urls)) byIso[path.split('/').pop()!.replace('.svg', '')] = url;

export function Flag({ nat, size = 22 }: { nat: string; size?: number }) {
  const iso = FLAGS[nat];
  const url = iso ? byIso[iso] : undefined;
  if (!url) return <span className="flag flag-none" style={{ width: size, height: size * 0.75 }} title={nat} />;
  return <img className="flag" src={url} width={size} height={Math.round(size * 0.75)} alt={nat} title={nat} loading="lazy" />;
}
