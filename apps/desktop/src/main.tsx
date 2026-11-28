import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { detectPlatform } from './platform';
import './fonts.css';
import './tokens.css';
import './styles.css';
import './styles/banners.css';
import './styles/dialogs.css';
import './styles/onboarding.css';
import './styles/settings.css';
import './styles/home.css';
import './styles/recorder.css';
import './styles/note.css';
import './styles/brief.css';
import './styles/palette.css';

document.documentElement.dataset.platform = detectPlatform(navigator);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
