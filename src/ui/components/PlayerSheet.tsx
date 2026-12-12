import { useGame } from '../store';
import { Flag } from './Flag';
import { Crest } from './Crest';
import { Meter, Shirt, Stars, Status } from './PlayerBits';
import { ovr } from '../../sim/player/ratings';
import { ATTR_OF } from '../../sim/team/formations';
import { money, rating, seasonLabel } from '../format';
import { useState } from 'react';
import { MoneyStepper } from './MarketBits';
import { SellDialog } from '../screens/Market';
import { listingOf } from '../../sim/market/market';
import { buyBlock, buyNow, makeOffer, myPendingOffer, priceOf, totalCost } from '../../sim/career/transfers';
import { potentialRange } from '../../sim/career/scout';
import type { Player, World } from '../../sim/types';

const POS_NAME: Record<string, string> = {
  GL: 'Goleiro', ZC: 'Zagueiro', ZD: 'Lateral direito', ZE: 'Lateral esquerdo', VOL: 'Volante', MC: 'Meio-campo',
  MEI: 'Meia', PD: 'Ponta direita', PE: 'Ponta esquerda', AT: 'Atacante',
};

export function PlayerSheet() {
  useGame((s) => s.rev);
  const id = useGame((s) => s.playerSheet);
  const world = useGame((s) => s.world);
  const close = () => useGame.getState().openPlayer(null);
  if (id === null || !world) return null;
  const p = world.players[id];
  if (!p) return null;
  const club = p.clubId ? world.clubs[p.clubId] : null;
  const s = p.stats;
  const mine = p.clubId === world.humanClubId;
  const main = ATTR_OF[p.pos];
  const bar = (label: string, k: 'ata' | 'def' | 'med') => (
    <div className={`attr ${k === main ? 'main' : ''}`}>
      <span>{label}</span>
      <span className="attr-bar"><i style={{ width: `${p[k]}%` }} /></span>
      <b>{p[k]}</b>
    </div>
  );
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="modal player-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <Shirt n={p.shirt} color={club?.crest.colors[0]} trim={club?.crest.colors[1]} />
          <h2 className="ellipsis">{p.name}</h2>
          <button className="close-x" onClick={close}>✕</button>
        </div>
        <div className="sheet-grid">
          <div className="sheet-card">
            <div className="bubble big">{ovr(p)}</div>
            <div className="sheet-pos">{p.pos} · {POS_NAME[p.pos]}</div>
            <div className="row center"><Flag nat={p.nationality} size={28} /> {p.nationality}</div>
            <div>{p.age} anos</div>
            {club && <div className="row center"><Crest spec={club.crest} size={26} initials={false} />{club.name}</div>}
            {mine && <div>Potencial: <Stars p={p} /></div>}
            {!mine && world.career?.scout?.results?.includes(p.id) && <div>Potencial (olheiro): <b>{potentialRange(p, world.potMax).join('–')}</b></div>}
          </div>
          <div className="sheet-attrs">
            {bar('Ataque', 'ata')}
            {bar('Defesa', 'def')}
            {bar('Meio', 'med')}
            <div className="sheet-kv">
              <span>Condição física</span><span><Meter v={p.fitness} /> {Math.round(p.fitness)}%</span>
              <span>Moral</span><span><Meter v={p.morale} /> {Math.round(p.morale)}</span>
              <span>Forma (últimas notas)</span><span>{p.form.length ? p.form.map(rating).join(' · ') : '—'}</span>
              <span>Status</span><span>{p.injury ? `${p.injury.kind} (${p.injury.days} dias)` : p.suspension > 0 ? `Suspenso (${p.suspension} jogo)` : 'Disponível'} <Status p={p} world={world} /></span>
              <span>Valor</span><span><b>{money(p.value)}</b></span>
              <span>Salário</span><span>{money(p.wage)} por ano</span>
              <span>Contrato até</span><span>{p.contractUntil}</span>
            </div>
          </div>
        </div>
        {club && <MarketBox key={p.id} world={world} p={p} mine={mine} />}
        <h3 className="sub">Temporada atual</h3>
        <div className="season-stats">
          <div><b>{s.apps}</b><small>jogos</small></div>
          <div><b>{s.goals}</b><small>gols</small></div>
          <div><b>{s.assists}</b><small>assist.</small></div>
          <div><b>{s.apps ? rating(s.ratingSum / s.apps) : '—'}</b><small>nota média</small></div>
          <div><b>{s.motm}</b><small>craque do jogo</small></div>
          <div><b>{s.yellows}/{s.reds}</b><small>cartões</small></div>
          {p.pos === 'GL' && <div><b>{s.cleanSheets}</b><small>sem sofrer gol</small></div>}
        </div>
        {p.history.length > 0 && (
          <>
            <h3 className="sub">Histórico</h3>
            <div className="table-wrap">
              <table className="ttable">
                <tbody>
                  <tr><th className="l">Temporada</th><th className="l">Clube</th><th>OVR</th><th>J</th><th>G</th><th>A</th><th>Nota</th></tr>
                  {[...p.history].reverse().map((h) => (
                    <tr key={h.season}>
                      <td className="l">{seasonLabel(h.season)}</td>
                      <td className="l">{world.clubs[h.clubId]?.name ?? '—'}</td>
                      <td className="strong">{h.ovr}</td><td>{h.apps}</td><td>{h.goals}</td><td>{h.assists}</td><td>{h.avgRating ? rating(h.avgRating) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function MarketBox({ world, p, mine }: { world: World; p: Player; mine: boolean }) {
  const notify = useGame((s) => s.notify);
  const openMarket = useGame((s) => s.openMarket);
  const { price, listed } = priceOf(world, p);
  const [amount, setAmount] = useState(listed ? price : p.value);
  const [selling, setSelling] = useState(false);
  if (mine) {
    const l = listingOf(world, p.id);
    return (
      <div className="market-box">
        {l ? <span>À venda por <b className="gold">{money(l.price)}</b></span> : <span className="muted">Não está à venda.</span>}
        <button className="btn small" onClick={() => setSelling(true)}>{l ? 'Mudar preço' : 'Colocar à venda'}</button>
        {selling && <SellDialog world={world} p={p} onClose={() => setSelling(false)} />}
      </div>
    );
  }
  const pending = myPendingOffer(world, p.id);
  const block = buyBlock(world, p, listed ? Math.min(price, amount) : amount);
  const close = () => useGame.getState().openPlayer(null);
  return (
    <div className="market-box buy">
      <div className="grow">
        {listed
          ? <div>Na lista de transferências por <b className="gold">{money(price)}</b> <span className="muted">(com comissões: {money(totalCost(price))})</span></div>
          : <div className="muted">O clube não colocou à venda. Valor de mercado {money(p.value)}: faça uma proposta (titulares e craques custam bem mais).</div>}
        {pending && <div className="cyan">Sua proposta de {money(pending.amount)}: {pending.status === 'contraproposta' ? `eles pedem ${money(pending.counter ?? 0)} (veja em Negociações)` : 'aguardando resposta (avance o dia)'}</div>}
        {block && <div className="bad">{block}</div>}
      </div>
      <div className="buy-actions">
        {listed && (
          <button className="btn green" disabled={!!buyBlock(world, p, price)} onClick={() => { const e = buyNow(world, p); notify(e ?? `${p.name} contratado por ${money(price)}!`, e ? 'bad' : 'ok'); if (!e) close(); }}>
            Comprar por {money(price)}
          </button>
        )}
        <MoneyStepper value={amount} onChange={setAmount} base={listed ? price : p.value} percents={listed ? [80, 90, 100] : [100, 130, 160, 200]} />
        <button className="btn small" disabled={!!buyBlock(world, p, amount)} onClick={() => {
          const r = makeOffer(world, p, amount);
          if (typeof r === 'string') return notify(r, 'bad');
          const msg = r.status === 'aceita' ? `${p.name} aceitou! Já é seu jogador.` : r.status === 'contraproposta' ? `Eles pedem ${money(r.counter ?? 0)}.` : r.status === 'recusada' ? 'Proposta recusada.' : 'Proposta enviada. A resposta sai quando o dia avançar.';
          notify(msg, r.status === 'recusada' ? 'bad' : 'ok');
          if (r.status === 'aceita') close();
        }}>Fazer proposta de {money(amount)}</button>
        <button className="link" onClick={() => openMarket('negociacoes')}>Ver negociações</button>
      </div>
    </div>
  );
}
