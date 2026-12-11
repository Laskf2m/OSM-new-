// Tela provisória: a interface de verdade chega no marco 4.
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

function App() {
  return (
    <main style={{ fontFamily: 'sans-serif', padding: 24 }}>
      <h1>Manager sem Espera</h1>
      <p>Núcleo da simulação pronto. A interface chega no próximo marco.</p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
