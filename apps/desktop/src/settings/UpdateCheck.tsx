import { useState } from 'react';
import { useI18n } from '../i18n/useI18n';

type Phase = { kind: 'idle' } | { kind: 'checking' } | { kind: 'current' } | { kind: 'found'; version: string } | { kind: 'installing' } | { kind: 'error'; error: unknown };

/** Nothing is requested until the first click; installing needs a second, separate click. */
export function UpdateCheck({ check, install }: { check: () => Promise<string | null>; install: () => Promise<void> }) {
  const { t, errorMessage } = useI18n();
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' });
  const fail = (e: unknown) => setPhase({ kind: 'error', error: e });
  const runCheck = () => {
    setPhase({ kind: 'checking' });
    check().then((version) => setPhase(version ? { kind: 'found', version } : { kind: 'current' })).catch(fail);
  };
  const runInstall = () => {
    setPhase({ kind: 'installing' });
    install().catch(fail);
  };
  return <section aria-label={t('updates')}><h3>{t('updates')}</h3>
    <p>{t('updates_intro')}</p>
    <button type="button" onClick={runCheck} disabled={phase.kind === 'checking' || phase.kind === 'installing'}>{t('updates_check')}</button>
    <p role="status">
      {phase.kind === 'checking' && t('updates_checking')}
      {phase.kind === 'current' && t('updates_current')}
      {phase.kind === 'found' && t('updates_found', { version: phase.version })}
      {phase.kind === 'installing' && t('updates_installing')}
    </p>
    {phase.kind === 'found' && <button type="button" onClick={runInstall}>{t('updates_install')}</button>}
    {phase.kind === 'error' && <p role="alert">{errorMessage(phase.error)}</p>}
  </section>;
}
