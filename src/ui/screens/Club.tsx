// Telas do clube: Diretoria, Estádio, Patrocinadores, Médico e Advogado.
import { useGame, useWorld } from '../store';
import { Crest } from '../components/Crest';
import { Credits } from '../components/MarketBits';
import { money, seasonLabel } from '../format';
import { ovr } from '../../sim/player/ratings';
import { boardObjective, leaguePosition } from '../../sim/career/career';
import {
  activeSponsor, appealSuspension, defaultSponsor, DOCTOR, ensureBoard, expandStadium, expansionCost, lawyerAvailable,
  levelForXp, physio, riskLabel, sellSlots, setTicketPrice, signSponsor, sponsorOffers, STADIUM,
  transferBudget, treatInjury, xpForLevel, XP,
} from '../../sim/career/club';
import { gatePerHomeGame, humanSponsorPerSeason, occupancy, tvPerSeason, upkeepPerSeason, wageBill } from '../../sim/economy/finance';
import type { MoneyBook, Player, SponsorDeal } from '../../sim/types';

function Page({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="content">
      <div className="page club-page">
        <h1 className="title upper">{title}</h1>
        {children}
      </div>
    </div>
  );
}

// ---------- diretoria ----------

export function Board() {
  const world = useWorld();
  const club = world.clubs[world.humanClubId!];
  const b = ensureBoard(world);
  const pos = leaguePosition(world, club.id);
  const obj = boardObjective(world, club.id);
  const conf = b.confidence;
  const mood = conf >= 70 ? ['😀', 'A diretoria está muito satisfeita.'] : conf >= 45 ? ['🙂', 'A diretoria confia no seu trabalho.']
    : conf >= 25 ? ['😟', 'A diretoria está preocupada. Melhore os resultados.'] : ['😠', 'Seu cargo está em risco!'];
  const career = world.career!;
  const xp = career.xp ?? 0;
  const lv = levelForXp(xp);
  const nextXp = xpForLevel(lv + 1);
  const curXp = xpForLevel(lv);
  const book = club.finance.season;
  return (
    <Page title="Diretoria">
      <div className="cols2">
        <section className="panel">
          <h3 className="sub">Objetivo da temporada</h3>
          <p className="big-line">Terminar a liga em <b className="gold">{obj}º</b> ou melhor</p>
          <p className="muted">{pos ? `Posição atual: ${pos}º` : 'A liga ainda não começou.'}</p>
          <h3 className="sub">Confiança da diretoria</h3>
          <div className="conf-row"><span className="conf-emoji">{mood[0]}</span><div className="conf-bar"><i style={{ width: `${conf}%`, background: conf >= 45 ? '#36c42e' : conf >= 25 ? '#f2c919' : '#e0343e' }} /></div><b>{Math.round(conf)}%</b></div>
          <p>{mood[1]}</p>
          <p className="muted small-line">Vitórias aumentam a confiança, derrotas diminuem. No fim da temporada, cumprir o objetivo e ganhar títulos ajudam muito.
            Se a confiança chegar a zero (ou ficar abaixo de 20% no fim da temporada), você é demitido e escolhe outro clube: o jogo continua.</p>
        </section>
        <section className="panel">
          <h3 className="sub">Orçamento</h3>
          <p className="big-line">Para contratações: <b className="gold">{money(transferBudget(world, club))}</b></p>
          <p className="muted small-line">Caixa {money(club.cash)} menos uma reserva de 2 meses de salários ({money(wageBill(world, club) / 6)}). Com caixa negativo, não dá para contratar.</p>
          <table className="ttable money-table">
            <tbody>
              <tr><th className="l">Nesta temporada</th><th>Receitas</th><th>Despesas</th></tr>
              <BookRows b={book} />
            </tbody>
          </table>
          {club.finance.lastSeason && <p className="muted small-line">Temporada passada: saldo {money(balance(club.finance.lastSeason))}.</p>}
        </section>
        <section className="panel">
          <h3 className="sub">Nível do manager</h3>
          <p className="big-line">Nível <b className="gold">{lv}</b> · {xp} XP</p>
          <div className="conf-bar"><i style={{ width: `${Math.min(100, ((xp - curXp) / Math.max(1, nextXp - curXp)) * 100)}%`, background: 'var(--cyan)' }} /></div>
          <p className="muted small-line">Faltam {nextXp - xp} XP para o nível {lv + 1}. Vitória +{XP.win}, empate +{XP.draw}, objetivo +{XP.objective}, liga +{XP.title}, copa +{XP.cup}, continental +{XP.continental}.</p>
          <p>Cada nível dá <Credits n={2} /> e a cada 4 níveis você ganha 1 vaga de venda (agora: {sellSlots(world)}).</p>
          {(career.jobs?.length ?? 0) > 0 && (
            <p className="muted small-line">Clubes que você treinou: {career.jobs!.map((j) => `${world.clubs[j.clubId]?.name} (${seasonLabel(j.season)})`).join(', ')}</p>
          )}
        </section>
      </div>
    </Page>
  );
}

function balance(b: MoneyBook): number {
  return b.tv + b.gate + b.sponsor + b.prize + b.sales - b.wages - b.upkeep - b.purchases;
}

function BookRows({ b }: { b: MoneyBook }) {
  const rows: [string, number, number][] = [
    ['TV', b.tv, 0], ['Bilheteria', b.gate, 0], ['Patrocínio', b.sponsor, 0], ['Prêmios', b.prize, 0],
    ['Vendas / compras', b.sales, b.purchases], ['Salários', 0, b.wages], ['Manutenção e obras', 0, b.upkeep],
  ];
  return (
    <>
      {rows.map(([k, i, o]) => <tr key={k}><td className="l">{k}</td><td className="ok">{i ? money(i) : '—'}</td><td className="bad">{o ? money(o) : '—'}</td></tr>)}
      <tr><td className="l strong">Saldo</td><td colSpan={2} className={`strong ${balance(b) >= 0 ? 'ok' : 'bad'}`}>{money(balance(b))}</td></tr>
    </>
  );
}

// ---------- estádio ----------

export function Stadium() {
  const world = useWorld();
  const notify = useGame((s) => s.notify);
  const club = world.clubs[world.humanClubId!];
  const st = club.stadium;
  const occ = occupancy(club);
  const cost = expansionCost(club);
  const price = st.ticketPrice ?? 0;
  const priceLabel = price === 0 ? 'normal' : price > 0 ? `+${price * 10}%` : `${price * 10}%`;
  return (
    <Page title="Estádio">
      <div className="cols2">
        <section className="panel stadium-card">
          <div className="stadium-art">🏟️</div>
          <h2 className="upper">{st.name}</h2>
          <p className="big-line">{st.capacity.toLocaleString('pt-BR')} lugares · nível {st.level}/{STADIUM.maxLevel}</p>
          <p>Público esperado: <b>{Math.round(st.capacity * occ).toLocaleString('pt-BR')}</b> ({Math.round(occ * 100)}%)</p>
          <p>Renda por jogo em casa: <b className="gold">{money(gatePerHomeGame(club))}</b></p>
          <p className="muted small-line">Manutenção: {money(upkeepPerSeason(club))} por temporada (estádio + centro de treino).</p>
        </section>
        <section className="panel">
          <h3 className="sub">Preço do ingresso</h3>
          <div className="price-row">
            <button className="btn dark small" disabled={price <= STADIUM.minPrice} onClick={() => { setTicketPrice(world, price - 1); useGame.getState().bump(); }}>−</button>
            <b className="price-val">{priceLabel}</b>
            <button className="btn dark small" disabled={price >= STADIUM.maxPrice} onClick={() => { setTicketPrice(world, price + 1); useGame.getState().bump(); }}>+</button>
          </div>
          <p className="muted small-line">Ingresso mais caro rende mais por torcedor, mas enche menos o estádio. Clubes com muita reputação aguentam preços mais altos.</p>
          <h3 className="sub">Ampliação</h3>
          {st.level >= STADIUM.maxLevel ? <p className="ok">Estádio no nível máximo.</p> : (
            <>
              <p>+{STADIUM.seatsPerLevel.toLocaleString('pt-BR')} lugares por <b className="gold">{money(cost)}</b></p>
              <button className="btn green" disabled={club.cash < cost} onClick={() => { const e = expandStadium(world); notify(e ?? `Estádio ampliado! Agora são ${club.stadium.capacity.toLocaleString('pt-BR')} lugares.`, e ? 'bad' : 'ok'); }}>Ampliar estádio</button>
              <p className="muted small-line">A obra fica pronta na hora. Mais lugares = mais bilheteria, mas a manutenção também sobe.</p>
            </>
          )}
          <p className="muted small-line">O centro de treino fica na tela de treino.</p>
        </section>
      </div>
    </Page>
  );
}

// ---------- patrocinadores ----------

function dealText(d: SponsorDeal): string[] {
  const out = [`${money(d.fixed)} fixos por temporada`];
  if (d.perWin) out.push(`+${money(d.perWin)} por vitória`);
  if (d.objectiveBonus) out.push(`+${money(d.objectiveBonus)} se cumprir o objetivo`);
  if (d.titleBonus) out.push(`+${money(d.titleBonus)} por título`);
  return out;
}

const KIND_LABEL: Record<SponsorDeal['kind'], string> = { pontual: 'Sem contrato', fixo: 'Valor garantido', vitoria: 'Por vitória', objetivo: 'Por objetivo' };

export function Sponsors() {
  const world = useWorld();
  const notify = useGame((s) => s.notify);
  const club = world.clubs[world.humanClubId!];
  const active = activeSponsor(world);
  const offers = sponsorOffers(world, club);
  return (
    <Page title="Patrocinadores">
      <section className="panel">
        <h3 className="sub">Contrato atual</h3>
        {active ? (
          <div className="deal current">
            <b className="upper gold">{active.name}</b> <span className="tag">{KIND_LABEL[active.kind]}</span>
            <p>{dealText(active).join(' · ')}</p>
            <p className="muted small-line">Válido até o fim da temporada {seasonLabel(active.untilSeason)}.</p>
          </div>
        ) : (
          <p>Sem patrocinador master: entram só patrocínios pontuais ({money(defaultSponsor(world, club).fixed)} por temporada). Escolha uma proposta abaixo.</p>
        )}
        <p className="muted small-line">Receita de patrocínio prevista nesta temporada: {money(humanSponsorPerSeason(world, club))} fixos + bônus. TV: {money(tvPerSeason(world, club))}.</p>
      </section>
      {!active && (
        <div className="deals">
          {offers.map((d, i) => (
            <section key={d.name} className="panel deal">
              <b className="upper gold">{d.name}</b> <span className="tag">{KIND_LABEL[d.kind]}</span>
              <ul>{dealText(d).map((t) => <li key={t}>{t}</li>)}</ul>
              <p className="muted small-line">Contrato até {seasonLabel(d.untilSeason)} ({d.untilSeason - world.season + 1} temporada(s)).</p>
              <button className="btn green" onClick={() => { const e = signSponsor(world, i); notify(e ?? `Contrato assinado com ${d.name}!`, e ? 'bad' : 'ok'); }}>Assinar</button>
            </section>
          ))}
        </div>
      )}
    </Page>
  );
}

// ---------- médico ----------

export function Doctor() {
  const world = useWorld();
  const notify = useGame((s) => s.notify);
  const openPlayer = useGame((s) => s.openPlayer);
  const club = world.clubs[world.humanClubId!];
  const players = club.squad.map((id) => world.players[id]).filter(Boolean);
  const injured = players.filter((p) => p.injury).sort((a, b) => b.injury!.days - a.injury!.days);
  const tired = players.filter((p) => !p.injury).sort((a, b) => a.fitness - b.fitness).slice(0, 10);
  const credits = world.career?.credits ?? 0;
  const usedPhysio = world.career?.physioDay === world.day;
  return (
    <Page title="Médico">
      <div className="cols2">
        <section className="panel">
          <h3 className="sub">Lesionados ({injured.length})</h3>
          {injured.length === 0 && <p className="ok">Nenhum jogador lesionado. 👍</p>}
          {injured.map((p) => (
            <div key={p.id} className="doc-row">
              <button className="link grow ellipsis" onClick={() => openPlayer(p.id)}><b>{p.name}</b> <span className="muted">{p.pos} · {ovr(p)}</span></button>
              <span className="bad">{p.injury!.kind} · {p.injury!.days} dia(s)</span>
              <button className="btn small" disabled={!!p.injury!.treated || credits < DOCTOR.treatCost} onClick={() => { const e = treatInjury(world, p.id); notify(e ?? `${p.name} volta em ${p.injury?.days} dia(s).`, e ? 'bad' : 'ok'); }}>
                {p.injury!.treated ? 'Tratado' : <>Tratar <Credits n={DOCTOR.treatCost} /></>}
              </button>
            </div>
          ))}
          <p className="muted small-line">Tratamento intensivo corta pela metade o tempo de recuperação (uma vez por lesão).</p>
        </section>
        <section className="panel">
          <h3 className="sub">Condição física e risco de lesão</h3>
          {tired.map((p) => (
            <div key={p.id} className="doc-row">
              <button className="link grow ellipsis" onClick={() => openPlayer(p.id)}><b>{p.name}</b> <span className="muted">{p.pos}</span></button>
              <span className="fit-bar"><i style={{ width: `${p.fitness}%` }} /></span>
              <span>{Math.round(p.fitness)}%</span>
              <RiskTag p={p} />
            </div>
          ))}
          <button className="btn green" disabled={usedPhysio || credits < DOCTOR.physioCost} onClick={() => { const e = physio(world); notify(e ?? `Fisioterapia feita: +${DOCTOR.physioGain}% de condição para todo o elenco.`, e ? 'bad' : 'ok'); }}>
            {usedPhysio ? 'Fisioterapia feita hoje' : <>Fisioterapia no elenco <Credits n={DOCTOR.physioCost} /></>}
          </button>
          <p className="muted small-line">Jogador cansado (condição baixa) e propenso a lesões tem mais risco. Poupe-os ou use a fisioterapia.</p>
        </section>
      </div>
    </Page>
  );
}

function RiskTag({ p }: { p: Player }) {
  const r = riskLabel(p);
  return <span className={`risk ${r === 'alto' ? 'bad' : r === 'médio' ? 'warn-t' : 'ok'}`}>risco {r}</span>;
}

// ---------- advogado ----------

export function Lawyer() {
  const world = useWorld();
  const notify = useGame((s) => s.notify);
  const club = world.clubs[world.humanClubId!];
  const suspended = club.squad.map((id) => world.players[id]).filter((p) => p && p.suspension > 0);
  const free = lawyerAvailable(world);
  return (
    <Page title="Advogado">
      <section className="panel">
        <p>Uma vez por temporada, o advogado entra com recurso e <b>anula a suspensão</b> de um jogador.</p>
        <p className={free ? 'ok' : 'muted'}>{free ? 'Recurso disponível nesta temporada.' : 'O recurso desta temporada já foi usado.'}</p>
        <h3 className="sub">Suspensos ({suspended.length})</h3>
        {suspended.length === 0 && <p className="muted">Nenhum jogador suspenso.</p>}
        {suspended.map((p) => (
          <div key={p.id} className="doc-row">
            <span className="grow"><b>{p.name}</b> <span className="muted">{p.pos} · {ovr(p)}</span></span>
            <span className="bad">{p.suspension} jogo(s)</span>
            <button className="btn small" disabled={!free} onClick={() => { const e = appealSuspension(world, p.id); notify(e ?? `Recurso aceito: ${p.name} está liberado!`, e ? 'bad' : 'ok'); }}>Entrar com recurso</button>
          </div>
        ))}
      </section>
    </Page>
  );
}

/** cartão do clube usado nas propostas de emprego */
export function ClubOffer({ clubId, onPick }: { clubId: string; onPick: () => void }) {
  const world = useWorld();
  const c = world.clubs[clubId];
  const lg = world.leagues.find((l) => l.id === c.leagueId);
  return (
    <button className="panel job-offer" onClick={onPick}>
      <Crest spec={c.crest} size={48} initials={false} />
      <span className="grow"><b className="upper">{c.name}</b><br /><small className="muted">{lg?.name} · reputação {Math.round(c.reputation)} · caixa {money(c.cash)}</small></span>
      <span className="btn green small">Assinar</span>
    </button>
  );
}

