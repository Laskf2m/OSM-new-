// Mostra o erro na tela (em vez de uma tela vazia) e permite voltar ao início.
import { Component, type ReactNode } from 'react';
import { useGame } from '../store';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="content">
        <div className="page">
          <section className="panel soon">
            <h1 className="title">Ops, algo deu errado nesta tela</h1>
            <p className="muted">{this.state.error.message}</p>
            <button className="btn" onClick={() => { this.setState({ error: null }); useGame.getState().go('home'); }}>Voltar ao início</button>
          </section>
        </div>
      </div>
    );
  }
}
