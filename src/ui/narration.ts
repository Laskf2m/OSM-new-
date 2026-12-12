// Narração em texto gerada a partir dos eventos da partida (a simulação só produz dados).
import type { MatchEvent } from '../sim/match/engine';
import type { World } from '../sim/types';

const pick = (arr: string[], seed: number) => arr[Math.abs(seed) % arr.length];

export interface Line {
  m: number;
  icon: string;
  text: string;
  side: 0 | 1 | null;
  strong?: boolean;
}

export function narrate(world: World, e: MatchEvent, i: number, names: [string, string]): Line | null {
  const pn = (id?: number) => (id !== undefined ? world.players[id]?.name ?? '?' : '?');
  const team = names[e.s];
  const seed = i * 7 + e.m;
  switch (e.k) {
    case 'kickoff': return { m: 0, icon: '📣', text: 'Rola a bola! Começa a partida.', side: null };
    case 'half': return { m: 45, icon: '⏸', text: 'Fim do primeiro tempo.', side: null, strong: true };
    case 'et-start': return { m: 90, icon: '⏱', text: 'Empate no tempo normal: vamos para a prorrogação!', side: null, strong: true };
    case 'et-end': return { m: 120, icon: '⏱', text: 'Fim da prorrogação.', side: null, strong: true };
    case 'fulltime': return { m: e.m, icon: '🏁', text: 'Fim de jogo!', side: null, strong: true };
    case 'goal':
      return {
        m: e.m, icon: '⚽', side: e.s, strong: true,
        text: `GOOOL do ${team}! ${pn(e.p)} ${pick(['manda para a rede', 'finaliza com categoria', 'não perdoa', 'balança as redes'], seed)}${e.p2 !== undefined ? ` (assistência de ${pn(e.p2)})` : ''}.`,
      };
    case 'penalty': return { m: e.m, icon: '⚽', side: e.s, strong: true, text: `GOOOL de pênalti! ${pn(e.p)} bate firme e marca para o ${team}.` };
    case 'pen-miss': return { m: e.m, icon: '❌', side: e.s, text: `Pênalti perdido! ${pn(e.p)} para nas mãos de ${pn(e.p2)}.` };
    case 'save':
      return { m: e.m, icon: '🧤', side: e.s, text: e.big ? `Que defesa! ${pn(e.p2)} salva a finalização de ${pn(e.p)}.` : `${pn(e.p)} chuta e ${pn(e.p2)} defende.` };
    case 'miss':
      return { m: e.m, icon: '💨', side: e.s, text: e.big ? `Inacreditável! ${pn(e.p)} perde um gol feito.` : `${pn(e.p)} ${pick(['arrisca, mas manda para fora', 'finaliza por cima do gol', 'chuta e a bola sai pela linha de fundo'], seed)}.` };
    case 'yellow': return { m: e.m, icon: '🟨', side: e.s, text: `Cartão amarelo para ${pn(e.p)} (${team}).` };
    case 'second-yellow': return { m: e.m, icon: '🟥', side: e.s, strong: true, text: `Segundo amarelo! ${pn(e.p)} é expulso.` };
    case 'red': return { m: e.m, icon: '🟥', side: e.s, strong: true, text: `Cartão vermelho direto para ${pn(e.p)}!` };
    case 'injury': return { m: e.m, icon: '✚', side: e.s, text: `${pn(e.p)} sente uma lesão e precisa de atendimento.` };
    case 'sub': return { m: e.m, icon: '🔄', side: e.s, text: `Substituição no ${team}: sai ${pn(e.p)}, entra ${pn(e.p2)}.` };
    case 'tactics': return { m: e.m, icon: '📋', side: e.s, text: `O ${team} muda a postura em campo.` };
    case 'offside': return i % 3 === 0 ? { m: e.m, icon: '🚩', side: e.s, text: `Impedimento de ${pn(e.p)}.` } : null;
    case 'shootout': return { m: 120, icon: e.big ? '✅' : '❌', side: e.s, text: `Pênaltis: ${pn(e.p)} ${e.big ? 'converte' : 'desperdiça'}.` };
    default: return null;
  }
}
