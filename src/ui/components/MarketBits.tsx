// Pedaços do mercado e do treino: campo de valor, aviso curto (toast), créditos.
import { useEffect } from 'react';
import { useGame } from '../store';
import { money } from '../format';

/** passo do ajuste conforme o tamanho do valor */
function stepOf(v: number): number {
  if (v < 1) return 0.05;
  if (v < 5) return 0.1;
  if (v < 20) return 0.5;
  if (v < 60) return 1;
  return 2;
}

const roundM = (v: number) => (v >= 10 ? Math.round(v * 10) / 10 : Math.round(v * 100) / 100);

/** valor em milhões com − / + e atalhos em % de uma referência */
export function MoneyStepper({ value, onChange, base, percents = [80, 100, 120, 150] }: {
  value: number; onChange: (v: number) => void; base: number; percents?: number[];
}) {
  const step = stepOf(value);
  return (
    <div className="money-stepper">
      <div className="row">
        <button className="btn dark small" onClick={() => onChange(roundM(Math.max(0.05, value - step)))}>−</button>
        <b className="money-value">{money(value)}</b>
        <button className="btn dark small" onClick={() => onChange(roundM(value + step))}>+</button>
      </div>
      <div className="row wrap-chips">
        {percents.map((pc) => (
          <button key={pc} className="chip-btn" onClick={() => onChange(roundM(Math.max(0.05, (base * pc) / 100)))}>{pc}%</button>
        ))}
      </div>
    </div>
  );
}

export function ToastView() {
  const toast = useGame((s) => s.toast);
  const clear = useGame((s) => s.clearToast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(clear, 3000);
    return () => clearTimeout(t);
  }, [toast, clear]);
  if (!toast) return null;
  return <div key={toast.id} className={`toast ${toast.kind}`} onClick={clear}>{toast.text}</div>;
}

export function Credits({ n }: { n: number }) {
  return <span className="credits" title="Créditos de treino"><span className="cred-ico">◆</span>{n}</span>;
}
