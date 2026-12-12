// Configurações: ritmo (treinos por dia, olheiro, sem esperas), dificuldade, lesões, partida ao vivo e saves.
import { useState } from 'react';
import { useGame, useWorld } from '../store';
import { downloadWorld, loadPrefs, savePrefs, type UiPrefs } from '../save';
import type { SimSettings } from '../../sim/types';
import * as sfx from '../sound';

const SPEEDS = ['1x', '2x', '4x', '8x'];

export function Settings() {
  const world = useWorld();
  const notify = useGame((s) => s.notify);
  const bump = useGame((s) => s.bump);
  const save = useGame((s) => s.save);
  const quit = useGame((s) => s.quitToStart);
  const [prefs, setPrefs] = useState<UiPrefs>(loadPrefs);
  const st = world.settings;
  const set = <K extends keyof SimSettings>(k: K, v: SimSettings[K]) => { st[k] = v; bump(); void save(); };
  const setPref = <K extends keyof UiPrefs>(k: K, v: UiPrefs[K]) => { const p = { ...prefs, [k]: v }; setPrefs(p); savePrefs(p); };

  return (
    <div className="content">
      <div className="page club-page">
        <h1 className="title upper">Configurações</h1>
        <div className="cols2">
          <section className="panel settings">
            <h3 className="sub">Ritmo do jogo</h3>
            <Row label="Treinos por dia de jogo" hint="Quantos ciclos de treino seu time faz a cada dia de jogo.">
              <Seg options={['1x', '2x', '3x']} value={st.trainingPerDay - 1} onChange={(i) => set('trainingPerDay', (i + 1) as 1 | 2 | 3)} />
            </Row>
            <Row label="Duração da busca do olheiro" hint="Em dias de jogo (0 = na hora).">
              <Seg options={['0', '1', '2', '3']} value={st.scoutDays} onChange={(i) => set('scoutDays', i)} />
            </Row>
            <Row label="Modo sem esperas" hint="Olheiro e respostas de propostas saem na hora.">
              <Toggle on={st.noWait} onChange={(v) => set('noWait', v)} />
            </Row>
            <h3 className="sub">Regras</h3>
            <Row label="Dificuldade" hint="Quanto a diretoria cobra por resultados.">
              <Seg options={['Fácil', 'Normal', 'Difícil']} value={st.difficulty - 1} onChange={(i) => set('difficulty', (i + 1) as 1 | 2 | 3)} />
            </Row>
            <Row label="Lesões" hint="Desligado: ninguém se machuca nas partidas.">
              <Toggle on={st.injuries} onChange={(v) => set('injuries', v)} />
            </Row>
            <Row label="Mercado de transferências" hint="Sem janelas: dá para comprar e vender o ano todo.">
              <span className="muted">Sempre aberto</span>
            </Row>
            <Row label="Idioma"><span className="muted">Português (Brasil)</span></Row>
          </section>
          <section className="panel settings">
            <h3 className="sub">Partida ao vivo</h3>
            <Row label="Velocidade inicial">
              <Seg options={SPEEDS} value={prefs.liveSpeed} onChange={(i) => setPref('liveSpeed', i)} />
            </Row>
            <Row label="Pausar no intervalo">
              <Toggle on={prefs.pauseAtHalf} onChange={(v) => setPref('pauseAtHalf', v)} />
            </Row>
            <h3 className="sub">Som</h3>
            <Row label="Efeitos sonoros" hint="Apito, torcida no gol, resultado e avisos.">
              <Toggle on={prefs.sound} onChange={(v) => { setPref('sound', v); if (v) setTimeout(() => sfx.ding(), 50); }} />
            </Row>
            <Row label="Volume">
              <Seg options={['Baixo', 'Médio', 'Alto']} value={prefs.volume <= 0.35 ? 0 : prefs.volume <= 0.75 ? 1 : 2} onChange={(i) => { setPref('volume', [0.3, 0.7, 1][i]); setTimeout(() => sfx.whistle(1), 50); }} />
            </Row>
            <h3 className="sub">Save</h3>
            <p className="muted small-line">O jogo salva sozinho a cada dia, no próprio navegador. Você pode ter até 3 jogos (escolha na tela inicial).</p>
            <div className="row wrap-row">
              <button className="btn" onClick={async () => { await save(); notify('Jogo salvo.'); }}>💾 Salvar agora</button>
              <button className="btn" onClick={() => { downloadWorld(world); notify('Arquivo do save baixado.'); }}>⬇ Exportar (.json)</button>
              <button className="btn dark" onClick={async () => { await save(); quit(); }}>Sair para o menu</button>
            </div>
            <p className="muted small-line">Para importar um save, use “Importar save” na tela inicial.</p>
            <h3 className="sub">Mundo</h3>
            <p className="muted small-line">Semente (seed) deste mundo: <b>{world.seed}</b> · temporada {world.season}. Mesmo mundo + mesmas decisões = mesmos resultados.</p>
          </section>
        </div>
      </div>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="set-row">
      <span className="grow"><b>{label}</b>{hint && <><br /><small className="muted">{hint}</small></>}</span>
      {children}
    </div>
  );
}

function Seg({ options, value, onChange }: { options: string[]; value: number; onChange: (i: number) => void }) {
  return (
    <div className="seg set-seg">
      {options.map((o, i) => <button key={o} className={value === i ? 'on' : ''} onClick={() => onChange(i)}>{o}</button>)}
    </div>
  );
}

function Toggle({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button className={`switch ${on ? 'on' : ''}`} role="switch" aria-checked={on} onClick={() => onChange(!on)}><i /></button>
  );
}
