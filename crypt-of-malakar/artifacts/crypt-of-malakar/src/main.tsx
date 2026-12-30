import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { installLiveViewport } from './lib/liveViewport';

installLiveViewport();

const rootElement = document.getElementById('root');

if (!rootElement) {
  throw new Error('Crypt of Malakar could not find its root element.');
}

createRoot(rootElement).render(<App />);
