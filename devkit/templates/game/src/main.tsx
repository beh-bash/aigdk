import { GameShell } from '@aigdk/ui';
import { createRoot } from 'react-dom/client';
import game from '../content/game.json';
import './styles.css';

function render() {
  document.title = game.title;
  root.render(<GameShell title={game.title} />);
}

const container = document.getElementById('root');
if (!container) throw new Error('Missing game root.');
const root = createRoot(container);
render();

if (import.meta.hot) {
  import.meta.hot.accept('../content/game.json', (updated) => {
    if (!updated || updated.default.id !== game.id || updated.default.schemaVersion !== game.schemaVersion) {
      window.location.reload();
      return;
    }
    document.title = updated.default.title;
    root.render(<GameShell title={updated.default.title} />);
  });
}
