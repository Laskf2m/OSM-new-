import { useEffect, useRef, useState } from 'react';
import { deleteSave, downloadWorld, freeSlotId, listSaves, loadWorld, MAX_SLOTS, parseWorld, saveWorld, type SaveMeta } from '../save';
import { useGame } from '../store';
import { dateLabel, seasonLabel } from '../format';

export function Start() {
  const go = useGame((s) => s.go);
  const loadGame = useGame((s) => s.loadGame);
  const [saves, setSaves] = useState<SaveMeta[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const refresh = () => listSaves().then(setSaves).catch(() => setSaves([]));
  useEffect(() => { void refresh(); }, []);

  const open = async (id: string) => {
    setBusy(id);
    const w = await loadWorld(id);
    if (w) loadGame(w, id);
    else { setMsg('Não foi possível abrir este save.'); setBusy(null); }
  };
  const exportSave = async (id: string) => {
    const w = await loadWorld(id);
    if (w) downloadWorld(w);
  };
  const remove = async (s: SaveMeta) => {
    if (!confirm(`Apagar o jogo do ${s.clubName} (${s.managerName})? Não dá para desfazer.`)) return;
    await deleteSave(s.id);
    void refresh();
  };
  const importFile = async (f: File) => {
    setMsg(null);
    const w = parseWorld(await f.text());
    if (typeof w === 'string') return setMsg(w);
    const slot = await freeSlotId();
    if (!slot) return setMsg(`Você já tem ${MAX_SLOTS} jogos salvos. Apague um para importar.`);
    await saveWorld(w, slot);
    loadGame(w, slot);
  };
  const full = (saves?.length ?? 0) >= MAX_SLOTS;

  return (
    <div className="start">
      <div className="start-logo">
        <span className="ball">⚽</span>
        <h1>MANAGER <span className="gold">SEM ESPERA</span></h1>
        <p className="muted">Seu jogo de manager offline. Avance quantos dias quiser.</p>
      </div>
      <div className="start-actions">
        {saves?.map((s, i) => (
          <div key={s.id} className="save-slot">
            <button className={`btn block ${i === 0 ? 'green' : ''}`} onClick={() => open(s.id)} disabled={!!busy}>
              {busy === s.id ? 'Carregando…' : i === 0 ? `Continuar · ${s.clubName}` : `Carregar · ${s.clubName}`}
            </button>
            <p className="save-line">
              {s.managerName} · temporada {seasonLabel(s.season)}{s.date ? ` · ${dateLabel(s.date)}` : ''}
              <button className="link" onClick={() => exportSave(s.id)}>exportar</button>
              <button className="link bad" onClick={() => remove(s)}>apagar</button>
            </p>
          </div>
        ))}
        <button className={`btn block ${saves?.length ? '' : 'green'}`} disabled={full} onClick={() => go('newgame')}>Novo jogo</button>
        {full && <p className="muted small-note">Você tem {MAX_SLOTS} jogos salvos (o máximo). Apague um para começar outro.</p>}
        <button className="btn dark block" onClick={() => fileRef.current?.click()}>Importar save (.json)</button>
        <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void importFile(f); e.target.value = ''; }} />
        {msg && <p className="bad small-note">{msg}</p>}
      </div>
    </div>
  );
}
