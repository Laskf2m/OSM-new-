import { useGame } from '../store';

const WHEN: Record<string, string> = {
  'Treino do time': 'no marco 5 (por enquanto o assistente escolhe quem treina, todo dia)',
  Mercado: 'no marco 5 (a CPU já negocia entre si)',
};

export function Soon() {
  const title = useGame((s) => s.soonTitle);
  const go = useGame((s) => s.go);
  return (
    <div className="content">
      <div className="page">
        <section className="panel soon">
          <h1 className="title upper">{title}</h1>
          <p>Esta tela chega {WHEN[title] ?? 'no marco 7'}.</p>
          <button className="btn" onClick={() => go('home')}>Voltar ao início</button>
        </section>
      </div>
    </div>
  );
}
