// Avatar de manager em estilo cartoon, gerado pela semente (sempre o mesmo para o mesmo manager).
import { createRng } from '../../sim/rng';

const SKIN = ['#f6d3b3', '#e9b48a', '#c98b5d', '#a86b42', '#7a4a2a', '#5a361f'];
const HAIR = ['#1b1209', '#3b2412', '#6b3f1d', '#a8742f', '#d9b25e', '#8a8a8a', '#d6d6d6'];
const BG = ['#1f6fd1', '#1593b8', '#2a9d5b', '#c9832b', '#8a3fb8', '#c23b4a'];

export function Avatar({ seed, size = 44, level }: { seed: number; size?: number; level?: number }) {
  const r = createRng(seed || 1);
  const skin = r.pick(SKIN);
  const hair = r.pick(HAIR);
  const bg = r.pick(BG);
  const hairStyle = r.int(0, 3);
  const glasses = r.chance(0.25);
  const beard = r.chance(0.3);
  return (
    <span className="avatar" style={{ width: size, height: size }}>
      <svg viewBox="0 0 100 100" width={size} height={size}>
        <circle cx={50} cy={50} r={48} fill={bg} stroke="#e7b84a" strokeWidth={4} />
        <path d="M18 100 C20 78 34 70 50 70 C66 70 80 78 82 100 Z" fill="#14325f" />
        <path d="M42 66 L50 78 L58 66 Z" fill="#ffffff" />
        <ellipse cx={50} cy={47} rx={20} ry={23} fill={skin} />
        <ellipse cx={29} cy={49} rx={4} ry={6} fill={skin} />
        <ellipse cx={71} cy={49} rx={4} ry={6} fill={skin} />
        {hairStyle === 0 && <path d="M29 42 C28 22 72 18 71 42 C66 32 56 30 50 30 C42 30 34 32 29 42 Z" fill={hair} />}
        {hairStyle === 1 && <path d="M28 46 C24 18 76 16 72 46 L68 34 C60 26 40 26 32 34 Z" fill={hair} />}
        {hairStyle === 2 && <path d="M30 38 C34 24 66 24 70 38 C62 32 38 32 30 38 Z" fill={hair} />}
        {hairStyle === 3 && <path d="M27 50 C22 20 78 20 73 50 C72 36 66 28 50 28 C34 28 28 36 27 50 Z" fill={hair} />}
        <ellipse cx={42} cy={47} rx={3} ry={3.6} fill="#1b1209" />
        <ellipse cx={58} cy={47} rx={3} ry={3.6} fill="#1b1209" />
        <path d="M37 40 L46 39" stroke={hair} strokeWidth={2.5} strokeLinecap="round" />
        <path d="M54 39 L63 40" stroke={hair} strokeWidth={2.5} strokeLinecap="round" />
        {glasses && <g fill="none" stroke="#1b1209" strokeWidth={2}><circle cx={42} cy={47} r={7} /><circle cx={58} cy={47} r={7} /><path d="M49 47 L51 47" /></g>}
        {beard && <path d="M31 52 C33 70 42 72 50 72 C58 72 67 70 69 52 C64 62 58 64 50 64 C42 64 36 62 31 52 Z" fill={hair} opacity={0.9} />}
        <path d="M43 59 C47 62 53 62 57 59" stroke="#7a2e1e" strokeWidth={2.5} fill="none" strokeLinecap="round" />
      </svg>
      {level !== undefined && <span className="avatar-level">{level}</span>}
    </span>
  );
}
