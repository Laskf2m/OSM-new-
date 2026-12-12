// Escudo em SVG gerado a partir das cores e do padrão do clube (nada de logos oficiais).
// Para usar uma imagem própria, preencha "imagemEscudo" em data/clubes.json.
import { useId } from 'react';
import type { CrestSpec } from '../../sim/types';

const SHAPES: Record<CrestSpec['shape'], string> = {
  escudo: 'M50 4 L92 16 L92 52 C92 78 72 92 50 100 C28 92 8 78 8 52 L8 16 Z',
  classico: 'M12 6 H88 V50 C88 76 70 92 50 100 C30 92 12 76 12 50 Z',
  redondo: 'M50 4 A48 48 0 1 1 49.9 4 Z',
};

/** cor clara ou escura, o que contrastar com o fundo */
function textOn(hex: string): string {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#0b1a33' : '#ffffff';
}

function Pattern({ spec }: { spec: CrestSpec }) {
  const [, c2] = spec.colors;
  switch (spec.pattern) {
    case 'listras-v':
      return <>{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={14 + i * 16} y={0} width={8} height={104} fill={c2} />)}</>;
    case 'listras-h':
      return <>{[0, 1, 2, 3, 4, 5].map((i) => <rect key={i} x={0} y={10 + i * 16} width={100} height={8} fill={c2} />)}</>;
    case 'metade':
      return <rect x={50} y={0} width={50} height={104} fill={c2} />;
    case 'diagonal':
      return <path d="M0 104 L100 0 L100 104 Z" fill={c2} />;
    case 'faixa':
      return <path d="M-10 18 L22 -10 L110 82 L78 110 Z" fill={c2} />;
    case 'faixa-h':
      return <rect x={0} y={38} width={100} height={24} fill={c2} />;
    case 'faixa-v':
      return <rect x={38} y={0} width={24} height={104} fill={c2} />;
    case 'cruz':
      return <><rect x={42} y={0} width={16} height={104} fill={c2} /><rect x={0} y={36} width={100} height={16} fill={c2} /></>;
    default:
      return null;
  }
}

export function Crest({ spec, size = 40, initials = true }: { spec: CrestSpec; size?: number; initials?: boolean }) {
  const id = useId().replace(/:/g, '');
  if (spec.image) return <img src={spec.image} width={size} height={size} alt={spec.initials} style={{ objectFit: 'contain' }} />;
  const path = SHAPES[spec.shape] ?? SHAPES.escudo;
  const [c1, c2] = spec.colors;
  const plain = spec.pattern === 'liso';
  const txt = plain ? textOn(c1) : '#ffffff';
  return (
    <svg width={size} height={size} viewBox="-4 0 108 104" className="crest" aria-label={spec.initials}>
      <defs>
        <clipPath id={`c${id}`}><path d={path} /></clipPath>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.28" />
          <stop offset="0.5" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#000000" stopOpacity="0.18" />
        </linearGradient>
      </defs>
      <path d={path} fill="#0b1a33" stroke="#e7b84a" strokeWidth={7} strokeLinejoin="round" />
      <g clipPath={`url(#c${id})`}>
        <rect x={0} y={0} width={100} height={104} fill={c1} />
        <Pattern spec={spec} />
        <rect x={0} y={0} width={100} height={104} fill={`url(#g${id})`} />
      </g>
      <path d={path} fill="none" stroke="#0b1a33" strokeWidth={2} />
      {initials && spec.pattern !== 'listras-v' && spec.pattern !== 'listras-h' && (
        <text x={50} y={62} textAnchor="middle" fontSize={spec.initials.length > 3 ? 22 : 28} fontWeight={700}
          fontFamily="'Barlow Condensed', sans-serif" fill={txt}
          stroke={plain ? 'none' : c1 === c2 ? '#000' : '#0b1a33'} strokeWidth={plain ? 0 : 3} paintOrder="stroke">
          {spec.initials}
        </text>
      )}
    </svg>
  );
}
