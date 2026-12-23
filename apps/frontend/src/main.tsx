import ReactDOM from 'react-dom/client';
import { App } from './App.js';
import './index.css';
import { tryRecoverFromStaleChunk } from './lib/chunkRecovery';

// Recuperação automática quando um novo deploy substitui chunks JS/CSS enquanto o PWA está aberto
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (event) => {
    const payload = event.payload ?? event;
    if (
      tryRecoverFromStaleChunk(payload) ||
      tryRecoverFromStaleChunk('Failed to fetch dynamically imported module')
    ) {
      event.preventDefault();
    }
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
