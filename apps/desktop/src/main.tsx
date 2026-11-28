import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { detectPlatform } from './platform';
import './fonts.css';
import './tokens.css';
import './styles.css';

document.documentElement.dataset.platform = detectPlatform(navigator);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
