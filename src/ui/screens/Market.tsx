import { useMemo, useState } from 'react';
import { useGame, useWorld, type MarketTab } from '../store';
import { Crest } from '../components/Crest';
import { Flag } from '../components/Flag';
import { Credits, MoneyStepper } from '../components/MarketBits';
import { ovr } from '../../sim/player/ratings';
import { ATTR_OF, POSITIONS, SECTOR_OF } from '../../sim/team/formations';
import { HUMAN_SELL_SLOTS, listingOf } from '../../sim/market/market';
import {
  acceptCounter, acceptIncoming, cancelOffer, counterIncoming, incomingOffers, listForSale, myListings, priceOf,
  rejectIncoming, removeFromSale, sellBlock,
} from '../../sim/career/transfers';
import { defaultScoutFilters, potentialRange, rushScout, SCOUT_RUSH_COST, startScout } from '../../sim/career/scout';
import { ensureCareer } from '../../sim/career/progress';
import type { Offer, Player, Pos, ScoutFilters, Sector, World } from '../../sim/types';
import { dateLabel, money } from '../format';

const SECTORS: [Sector | 'ALL', string][] = [['ALL', 'Todos'], ['GOL', 'Goleiros'], ['DEF', 'Defensores'], ['MEI', 'Meias'], ['ATA', 'Atacantes']];
type SortKey = 'name' | 'age' | 'pos' | 'club' | 'ata' | 'def' | 'med' | 'price' | 'ovr';

/** propostas que pedem atenção do humano (recebidas pendentes + contrapropostas para ele) */
export function marketAlerts(world: World): number {
  const id = world.humanClubId;
  return world.market.offers.filter((o) => (o.to === id && o.status === 'pendente') || (o.from === id && o.status === 'contraproposta')).length;
}

export function Market() {
  const world = useWorld();
  const tab = useGame((s) => s.marketTab);
  const setTab = useGame((s) => s.setMarketTab);
  const listed = myListings(world).length;
  const incoming = incomingOffers(world).length;
  const counters = world.market.offers.filter((o) => o.from === world.humanClubId && o.status === 'contraproposta').length;
  const scoutReady = !!world.career?.scout?.results;
  const tabs: [MarketTab, string, number][] = [
    ['lista', 'Lista de transferências', 0],
    ['olheiro', 'Olheiro', 0],
    ['vender', `Vender jogadores (${listed}/${HUMAN_SELL_SLOTS})`, 0],
    ['negociacoes', 'Negociações', incoming + counters],
    ['historico', 'Transferências', 0],
  ];
  return (
    <div className="content">
      <div className="tabs">
        {tabs.map(([t, label, n]) => (
          <button key={t} className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>
            {label}{n > 0 && <span className="tab-badge">{n}</span>}{t === 'olheiro' && scoutReady && tab !== t && <span className="tab-badge">!</span>}
          </button>
        ))}
      </div>
      <div className="page">
        {tab === 'lista' && <ListTab world={world} />}
        {tab === 'olheiro' && <ScoutTab world={world} />}
        {tab === 'vender' && <SellTab world={world} />}
        {tab === 'negociacoes' && <DealsTab world={world} />}
        {tab === 'historico' && <HistoryTab world={world} />}
      </div>
    </div>
  );
}

// ---------- tabela de jogadores (lista e olheiro) ----------

function PlayerTable({ world, players, showPotential, empty }: { world: World; players: Player[]; showPotential?: boolean; empty: string }) {
  const openPlayer = useGame((s) => s.openPlayer);
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'ovr', dir: -1 });
  const rows = useMemo(() => {
    const val = (p: Player): number | string => {
      switch (sort.key) {
        case 'name': return p.name;
        case 'age': return p.age;
        case 'pos': return POSITIONS.indexOf(p.pos);
        case 'club': return world.clubs[p.clubId!]?.name ?? '';
        case 'price': return priceOf(world, p).price;
        case 'ovr': return ovr(p);
        default: return p[sort.key];
      }
    };
    return [...players].sort((a, b) => {
      const va = val(a), vb = val(b);
      const c = typeof va === 'string' ? va.localeCompare(vb as string, 'pt') : va - (vb as number);
      return c * sort.dir || ovr(b) - ovr(a);
    });
  }, [players, sort, world]);
  const shown = rows.slice(0, 150);
  const th = (key: SortKey, label: string, cls = '') => (
    <th className={`sortable ${cls}`} onClick={() => setSort((s) => ({ key, dir: s.key === key ? (s.dir === 1 ? -1 : 1) : key === 'name' || key === 'club' || key === 'pos' ? 1 : -1 }))}>
      {label}{sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
    </th>
  );
  if (players.length === 0) return <p className="empty">{empty}</p>;
  return (
    <div className="table-wrap">
      <div className="table-scroll">
        <table className="ttable">
          <tbody>
            <tr>
              {th('name', 'Jogador', 'l')}{th('age', 'IDD')}<th>NAC</th>{th('pos', 'POS')}{th('club', 'Time', 'l hide-sm')}
              {th('ata', 'ATA')}{th('def', 'DEF')}{th('med', 'MÉD')}{showPotential && <th>POT.</th>}{th('price', 'Preço')}
            </tr>
            {shown.map((p) => {
              const club = world.clubs[p.clubId!];
              const mgr = club ? world.managers[club.managerId] : null;
              const l = listingOf(world, p.id);
              const price = priceOf(world, p);
              const main = ATTR_OF[p.pos];
              const [lo, hi] = showPotential ? potentialRange(p, world.potMax) : [0, 0];
              return (
                <tr key={p.id} className="click" onClick={() => openPlayer(p.id)}>
                  <td className="name">{p.name}{l?.sale && <span className="tag sale"> SALE</span>}</td>
                  <td className="dim">{p.age}</td>
                  <td><Flag nat={p.nationality} /></td>
                  <td className="dim">{p.pos}</td>
                  <td className="l hide-sm">
                    {club && <span className="club-cell"><Crest spec={club.crest} size={22} initials={false} /><span><b>{club.name}</b><small>{mgr?.name}</small></span></span>}
                  </td>
                  <td className={main === 'ata' ? 'strong' : 'dim'}>{p.ata}</td>
                  <td className={main === 'def' ? 'strong' : 'dim'}>{p.def}</td>
                  <td className={main === 'med' ? 'strong' : 'dim'}>{p.med}</td>
                  {showPotential && <td className="strong">{lo === hi ? lo : `${lo}–${hi}`}</td>}
                  <td className="strong">{price.listed ? money(price.price) : <span className="dim" title="Não está à venda: faça uma proposta">~{money(p.value)}</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > shown.length && <p className="muted center">Mostrando {shown.length} de {rows.length}. Use os filtros para achar mais.</p>}
    </div>
  );
}

function useNationalities(world: World): string[] {
  return useMemo(() => {
    const set = new Set<string>();
    for (const p of Object.values(world.players)) if (p.clubId) set.add(p.nationality);
    return [...set].sort((a, b) => a.localeCompare(b, 'pt'));
  }, [world.season]); // eslint-disable-line react-hooks/exhaustive-deps
}

// ---------- lista de transferências ----------

const PRICE_CAPS = [0, 1, 3, 5, 10, 20, 40, 80];
const AGE_CAPS = [0, 21, 23, 25, 29, 32];
const OVR_MINS = [0, 70, 75, 78, 80, 83, 85];

function ListTab({ world }: { world: World }) {
  const human = world.humanClubId;
  const [sector, setSector] = useState<Sector | 'ALL'>('ALL');
  const [q, setQ] = useState('');
  const [maxPrice, setMaxPrice] = useState(0);
  const [maxAge, setMaxAge] = useState(0);
  const [minOvr, setMinOvr] = useState(0);
  const [league, setLeague] = useState('');
  const club = world.clubs[human!];
  const players = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return world.market.listings
      .filter((l) => l.clubId !== human)
      .map((l) => ({ p: world.players[l.playerId], l }))
      .filter(({ p, l }) => p && p.clubId
        && (sector === 'ALL' || SECTOR_OF[p.pos] === sector)
        && (!needle || p.name.toLowerCase().includes(needle))
        && (!maxPrice || l.price <= maxPrice)
        && (!maxAge || p.age <= maxAge)
        && (!minOvr || ovr(p) >= minOvr)
        && (!league || world.clubs[p.clubId].leagueId === league))
      .map(({ p }) => p);
  }, [world, world.market.listings.length, human, sector, q, maxPrice, maxAge, minOvr, league]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="seg big-seg">
        {SECTORS.map(([s, label]) => <button key={s} className={sector === s ? 'on' : ''} onClick={() => setSector(s)}>{label}</button>)}
      </div>
      <div className="filters">
        <input className="search" placeholder="Buscar por nome" value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={maxPrice} onChange={(e) => setMaxPrice(+e.target.value)}>
          {PRICE_CAPS.map((v) => <option key={v} value={v}>{v ? `Até ${money(v)}` : 'Qualquer preço'}</option>)}
        </select>
        <select value={maxAge} onChange={(e) => setMaxAge(+e.target.value)}>
          {AGE_CAPS.map((v) => <option key={v} value={v}>{v ? `Até ${v} anos` : 'Qualquer idade'}</option>)}
        </select>
        <select value={minOvr} onChange={(e) => setMinOvr(+e.target.value)}>
          {OVR_MINS.map((v) => <option key={v} value={v}>{v ? `Overall ${v}+` : 'Qualquer overall'}</option>)}
        </select>
        <select value={league} onChange={(e) => setLeague(e.target.value)}>
          <option value="">Todas as ligas</option>
          {world.leagues.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <span className="muted">Seu caixa: <b className="gold">{money(club.cash)}</b> · compras pagam +10% de comissões</span>
      </div>
      <PlayerTable world={world} players={players} empty="Nenhum jogador à venda com esses filtros." />
    </>
  );
}

// ---------- olheiro ----------

const QUALITY: [number, number, string][] = [[0, 99, 'Qualquer'], [60, 69, '60–69'], [70, 74, '70–74'], [75, 79, '75–79'], [80, 84, '80–84'], [85, 99, '85+']];
const SCOUT_AGES: [number, string][] = [[40, 'Qualquer'], [19, 'Até 19'], [21, 'Até 21'], [23, 'Até 23'], [25, 'Até 25'], [29, 'Até 29']];

function ScoutTab({ world }: { world: World }) {
  const notify = useGame((s) => s.notify);
  const career = ensureCareer(world);
  const nats = useNationalities(world);
  const [f, setF] = useState<ScoutFilters>(() => career.scout?.filters ?? defaultScoutFilters());
  const scout = career.scout;
  const results = useMemo(
    () => (scout?.results ?? []).map((id) => world.players[id]).filter((p) => p && p.clubId && p.clubId !== world.humanClubId),
    [scout?.results, world.players, world.day], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const searching = scout && !scout.results;
  const daysLeft = scout ? Math.max(1, scout.readyDay - world.day) : 0;
  const noWait = world.settings.noWait;
  const posOptions = POSITIONS.filter((p) => f.sector === 'ALL' || SECTOR_OF[p] === f.sector);
  const quality = QUALITY.findIndex(([a, b]) => a === f.minOvr && b === f.maxOvr);
  const start = (rush: boolean) => {
    const e = startScout(world, f, rush);
    const done = world.career?.scout?.results;
    notify(e ?? (done ? `O olheiro encontrou ${done.length} jogadores.` : `O olheiro saiu em busca. Volta em ${world.settings.scoutDays} dia(s) de jogo.`), e ? 'bad' : 'ok');
  };
  return (
    <>
      <div className="panel scout-form">
        <div className="seg">
          {SECTORS.map(([s, label]) => <button key={s} className={f.sector === s ? 'on' : ''} onClick={() => setF({ ...f, sector: s, pos: null })}>{label}</button>)}
        </div>
        <div className="filters">
          <label>Posição
            <select value={f.pos ?? ''} onChange={(e) => setF({ ...f, pos: (e.target.value || null) as Pos | null })}>
              <option value="">Qualquer</option>
              {posOptions.map((p) => <option key={p} value={p}>{p}</option>)}
            </select>
          </label>
          <label>Qualidade
            <select value={quality < 0 ? 0 : quality} onChange={(e) => { const [a, b] = QUALITY[+e.target.value]; setF({ ...f, minOvr: a, maxOvr: b }); }}>
              {QUALITY.map(([, , label], i) => <option key={label} value={i}>{label}</option>)}
            </select>
          </label>
          <label>Idade
            <select value={f.maxAge} onChange={(e) => setF({ ...f, maxAge: +e.target.value })}>
              {SCOUT_AGES.map(([v, label]) => <option key={v} value={v}>{label}</option>)}
            </select>
          </label>
          <label>Nacionalidade
            <select value={f.nationality ?? ''} onChange={(e) => setF({ ...f, nationality: e.target.value || null })}>
              <option value="">Qualquer</option>
              {nats.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
          <label>Liga
            <select value={f.leagueId ?? ''} onChange={(e) => setF({ ...f, leagueId: e.target.value || null })}>
              <option value="">Todas</option>
              {world.leagues.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
            </select>
          </label>
        </div>
        <div className="row">
          <button className="btn green" onClick={() => start(false)}>{noWait ? 'Buscar' : 'Começar'}</button>
          {!noWait && (
            <button className="btn gold" disabled={career.credits < SCOUT_RUSH_COST} onClick={() => start(true)}>
              Buscar agora <Credits n={SCOUT_RUSH_COST} />
            </button>
          )}
          <span className="muted">Você tem <Credits n={career.credits} /> créditos.</span>
        </div>
      </div>
      {searching ? (
        <div className="panel center scout-wait">
          <p className="big-line">🔎 O olheiro está procurando… volta em <b className="gold">{daysLeft} dia(s) de jogo</b>.</p>
          <button className="btn gold small" disabled={career.credits < SCOUT_RUSH_COST}
            onClick={() => { const e = rushScout(world); notify(e ?? 'O olheiro voltou com a lista!', e ? 'bad' : 'ok'); }}>
            Terminar agora <Credits n={SCOUT_RUSH_COST} />
          </button>
        </div>
      ) : scout ? (
        <>
          <h3 className="sub">Relatório do olheiro · potencial estimado na coluna POT.</h3>
          <PlayerTable world={world} players={results} showPotential empty="O olheiro não achou ninguém com esses filtros. Tente filtros mais amplos." />
        </>
      ) : (
        <p className="empty">Escolha os filtros e mande o olheiro procurar. Ele encontra jogadores de todos os clubes, à venda ou não, e estima o potencial.</p>
      )}
    </>
  );
}

// ---------- vender ----------

function SellTab({ world }: { world: World }) {
  const notify = useGame((s) => s.notify);
  const openPlayer = useGame((s) => s.openPlayer);
  const club = world.clubs[world.humanClubId!];
  const listings = myListings(world);
  const [selling, setSelling] = useState<Player | null>(null);
  const offersFor = (id: number) => world.market.offers.filter((o) => o.playerId === id && o.to === club.id && o.status === 'pendente').length;
  const squad = club.squad.map((id) => world.players[id]).sort((a, b) => POSITIONS.indexOf(a.pos) - POSITIONS.indexOf(b.pos) || ovr(b) - ovr(a));
  return (
    <>
      <p className="muted">Coloque até {HUMAN_SELL_SLOTS} jogadores à venda. Os clubes da CPU fazem propostas ao longo dos dias (veja em Negociações).
        Preço perto do valor de mercado atrai mais propostas.</p>
      <div className="sell-slots">
        {Array.from({ length: HUMAN_SELL_SLOTS }, (_, i) => {
          const l = listings[i];
          const p = l ? world.players[l.playerId] : null;
          if (!l || !p) return <div key={i} className="panel sell-slot empty-slot">Vaga livre</div>;
          const n = offersFor(p.id);
          return (
            <div key={i} className="panel sell-slot">
              <button className="trainee" onClick={() => openPlayer(p.id)}>
                <span className="bubble">{ovr(p)}</span>
                <span className="grow"><b className="upper ellipsis">{p.name}</b><span className="muted">{p.pos} · {p.age} anos</span></span>
              </button>
              <div>Preço: <b className="gold">{money(l.price)}</b> <span className="muted">(valor {money(p.value)})</span></div>
              <div className="muted">{n > 0 ? <b className="ok">{n} proposta(s)!</b> : `à venda há ${world.day - l.day} dia(s)`}</div>
              <div className="row">
                <button className="btn dark small" onClick={() => setSelling(p)}>Mudar preço</button>
                <button className="btn red small" onClick={() => { removeFromSale(world, p); notify(`${p.name} saiu da lista.`); }}>Tirar</button>
              </div>
            </div>
          );
        })}
      </div>
      <div className="table-wrap">
        <div className="table-scroll">
          <table className="ttable">
            <tbody>
              <tr><th className="l">Seu elenco</th><th>IDD</th><th>POS</th><th>OVR</th><th className="hide-sm">Jogos</th><th>Valor</th><th /></tr>
              {squad.map((p) => {
                const l = listingOf(world, p.id);
                return (
                  <tr key={p.id} className={l ? 'me' : ''}>
                    <td className="name click-cell" onClick={() => openPlayer(p.id)}>{p.name}{club.lineup.includes(p.id) && <span className="tag trn"> titular</span>}</td>
                    <td className="dim">{p.age}</td>
                    <td className="dim">{p.pos}</td>
                    <td className="strong">{ovr(p)}</td>
                    <td className="dim hide-sm">{p.stats.apps}</td>
                    <td className="strong">{money(p.value)}</td>
                    <td>{l ? <span className="tag sale">à venda</span> : <button className="btn small" onClick={() => setSelling(p)}>Vender</button>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {selling && <SellDialog world={world} p={selling} onClose={() => setSelling(null)} />}
    </>
  );
}

export function SellDialog({ world, p, onClose }: { world: World; p: Player; onClose: () => void }) {
  const notify = useGame((s) => s.notify);
  const l = listingOf(world, p.id);
  const [price, setPrice] = useState(l?.price ?? p.value);
  const block = sellBlock(world, p);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal small-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head"><h2>Vender {p.name}</h2><button className="close-x" onClick={onClose}>✕</button></div>
        <p>Overall <b>{ovr(p)}</b> · {p.age} anos · valor de mercado <b className="gold">{money(p.value)}</b></p>
        {block ? <p className="warn">{block}</p> : (
          <>
            <p className="muted">Preço pedido:</p>
            <MoneyStepper value={price} onChange={setPrice} base={p.value} />
            <p className="muted">{price < p.value * 0.9 ? 'Abaixo do valor: aparece como SALE e atrai propostas rápido.' : price > p.value * 1.3 ? 'Bem acima do valor: as propostas podem demorar.' : 'Preço justo.'}</p>
          </>
        )}
        <div className="modal-foot">
          <button className="btn dark" onClick={onClose}>Cancelar</button>
          <button className="btn green" disabled={!!block} onClick={() => { const e = listForSale(world, p, price); notify(e ?? `${p.name} está à venda por ${money(price)}.`, e ? 'bad' : 'ok'); if (!e) onClose(); }}>
            {l ? 'Salvar preço' : 'Colocar à venda'}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------- negociações ----------

const STATUS_LABEL: Record<Offer['status'], string> = {
  pendente: 'aguardando resposta', aceita: 'aceita', recusada: 'recusada', contraproposta: 'contraproposta', cancelada: 'cancelada',
};

function DealsTab({ world }: { world: World }) {
  const notify = useGame((s) => s.notify);
  const openPlayer = useGame((s) => s.openPlayer);
  const human = world.humanClubId!;
  const [counter, setCounter] = useState<{ offer: Offer; amount: number } | null>(null);
  const received = incomingOffers(world).sort((a, b) => b.amount - a.amount);
  const mine = world.market.offers.filter((o) => o.from === human).sort((a, b) => b.id - a.id).slice(0, 30);
  const playerCell = (p: Player | undefined) => p ? (
    <button className="link" onClick={() => openPlayer(p.id)}>{p.name}</button>
  ) : '—';
  return (
    <>
      <h3 className="sub">Propostas recebidas</h3>
      {received.length === 0 && <p className="muted">Nenhuma proposta pelos seus jogadores agora. Coloque jogadores à venda na aba Vender.</p>}
      <div className="deals">
        {received.map((o) => {
          const p = world.players[o.playerId];
          const buyer = world.clubs[o.from];
          const left = Math.max(0, 7 - (world.day - o.day));
          return (
            <div key={o.id} className="panel deal">
              <div className="row"><Crest spec={buyer.crest} size={30} initials={false} /><b className="grow ellipsis">{buyer.name}</b><span className="muted">expira em {left} dia(s)</span></div>
              <div>quer {playerCell(p)} <span className="muted">({p ? `${ovr(p)} · valor ${money(p.value)}` : ''})</span></div>
              <div className="deal-amount">{money(o.amount)}</div>
              <div className="row">
                <button className="btn green small" onClick={() => { const e = acceptIncoming(world, o); notify(e ?? `${p?.name} vendido para o ${buyer.name} por ${money(o.amount)}!`, e ? 'bad' : 'ok'); }}>Aceitar</button>
                <button className="btn small" onClick={() => setCounter({ offer: o, amount: Math.round(o.amount * 1.15 * 10) / 10 })}>Contraproposta</button>
                <button className="btn red small" onClick={() => { rejectIncoming(o); notify('Proposta recusada.'); }}>Recusar</button>
              </div>
            </div>
          );
        })}
      </div>

      <h3 className="sub">Minhas propostas</h3>
      {mine.length === 0 && <p className="muted">Você ainda não fez propostas. Toque em um jogador na Lista ou no Olheiro.</p>}
      {mine.length > 0 && (
        <div className="table-wrap">
          <div className="table-scroll">
            <table className="ttable">
              <tbody>
                <tr><th className="l">Jogador</th><th className="l">Clube</th><th>Proposta</th><th>Situação</th><th /></tr>
                {mine.map((o) => {
                  const p = world.players[o.playerId];
                  const seller = world.clubs[o.to];
                  return (
                    <tr key={o.id}>
                      <td className="name">{playerCell(p)}</td>
                      <td className="l">{seller?.name}</td>
                      <td className="strong">{money(o.amount)}</td>
                      <td><span className={`tag st-${o.status}`}>{STATUS_LABEL[o.status]}{o.status === 'contraproposta' && o.counter ? `: ${money(o.counter)}` : ''}</span></td>
                      <td>
                        {o.status === 'contraproposta' && (
                          <span className="row nowrap">
                            <button className="btn green small" onClick={() => { const e = acceptCounter(world, o); notify(e ?? `${p?.name} é seu! Pago ${money(o.amount)} (+10% de comissões).`, e ? 'bad' : 'ok'); }}>Aceitar {money(o.counter ?? 0)}</button>
                            <button className="btn dark small" onClick={() => { cancelOffer(o); notify('Negociação encerrada.'); }}>Desistir</button>
                          </span>
                        )}
                        {o.status === 'pendente' && (
                          <span className="row nowrap"><span className="muted">resposta ao avançar o dia</span>
                            <button className="btn dark small" onClick={() => { cancelOffer(o); notify('Proposta cancelada.'); }}>Cancelar</button></span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {counter && (() => {
        const p = world.players[counter.offer.playerId];
        const buyer = world.clubs[counter.offer.from];
        return (
          <div className="modal-backdrop" onClick={() => setCounter(null)}>
            <div className="modal small-modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-head"><h2>Contraproposta</h2><button className="close-x" onClick={() => setCounter(null)}>✕</button></div>
              <p>{buyer.name} ofereceu <b className="gold">{money(counter.offer.amount)}</b> por {p?.name}. Quanto você pede?</p>
              <MoneyStepper value={counter.amount} onChange={(amount) => setCounter({ ...counter, amount })} base={counter.offer.amount} percents={[105, 110, 120, 140]} />
              <p className="muted">A resposta sai na hora. Se pedir demais, o clube desiste.</p>
              <div className="modal-foot">
                <button className="btn dark" onClick={() => setCounter(null)}>Voltar</button>
                <button className="btn green" onClick={() => { const r = counterIncoming(world, counter.offer, counter.amount); notify(r.message, r.accepted ? 'ok' : 'bad'); setCounter(null); }}>Enviar</button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}

// ---------- histórico ----------

function HistoryTab({ world }: { world: World }) {
  const openPlayer = useGame((s) => s.openPlayer);
  const human = world.humanClubId!;
  const lg = world.clubs[human].leagueId;
  const [scope, setScope] = useState<'meu' | 'liga' | 'todas'>('todas');
  const rows = [...world.market.history].reverse().filter((t) =>
    scope === 'todas' ? true
      : scope === 'meu' ? t.from === human || t.to === human
        : (t.from && world.clubs[t.from]?.leagueId === lg) || world.clubs[t.to]?.leagueId === lg,
  ).slice(0, 200);
  const clubCell = (id: string | null) => {
    const c = id ? world.clubs[id] : null;
    return c ? <span className="club-cell"><Crest spec={c.crest} size={20} initials={false} /><span>{c.name}</span></span> : <span className="dim">sem clube</span>;
  };
  return (
    <>
      <div className="seg big-seg">
        {([['todas', 'Todas'], ['liga', 'Minha liga'], ['meu', 'Meu clube']] as const).map(([k, label]) => (
          <button key={k} className={scope === k ? 'on' : ''} onClick={() => setScope(k)}>{label}</button>
        ))}
      </div>
      {rows.length === 0 ? <p className="empty">Nenhuma transferência ainda.</p> : (
        <div className="table-wrap">
          <div className="table-scroll">
            <table className="ttable">
              <tbody>
                <tr><th className="l hide-sm">Data</th><th className="l">Jogador</th><th>IDD</th><th>OVR</th><th className="l">De</th><th className="l">Para</th><th>Valor</th></tr>
                {rows.map((t, i) => (
                  <tr key={i} className={`click ${t.from === human || t.to === human ? 'me' : ''}`} onClick={() => world.players[t.playerId] && openPlayer(t.playerId)}>
                    <td className="l dim hide-sm">{t.date ? dateLabel(t.date) : ''}</td>
                    <td className="name">{t.name}</td>
                    <td className="dim">{t.age}</td>
                    <td className="strong">{t.ovr}</td>
                    <td className="l">{clubCell(t.from)}</td>
                    <td className="l">{clubCell(t.to)}</td>
                    <td className="strong">{t.fee > 0 ? money(t.fee) : 'grátis'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
