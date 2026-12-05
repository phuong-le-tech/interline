import { RecordingPreferences, AiUsage } from './RecordingPreferences';
import { useEffect, useId, useRef, useState } from 'react';
import { inTauri, type CoreClient, type ModelView, SystemSettings } from '../coreClient';
import { setLanguage, translate, useI18n, type Language } from '../i18n/useI18n';
import { Models } from '../Models';
import type { Levels } from '../Meters';
import { PrivacyData } from './PrivacyData';
import { Storage } from './Storage';
import { ShortcutList } from './Shortcuts';
import { Permissions, AudioTest } from './Permissions';
import { Providers } from './Providers';
import { CalendarSettings } from './CalendarSettings';
import { UpdateCheck } from './UpdateCheck';
import { invoke } from '@tauri-apps/api/core';

const sections = ['general', 'audio', 'transcription', 'ai', 'calendar', 'privacy', 'storage', 'about'] as const;
type Section = typeof sections[number];
export type SettingsProps = { client: CoreClient; models: ModelView[]; onDownload: (id: string) => void;
  levels: Levels; active: boolean; onTestDisposed: (id: string) => void; onError: (error: unknown) => void; onChanged: () => void };

export type SettingsSection = Section;

export function Settings(props: SettingsProps & { initialSection?: Section }) {
  const { client } = props;
  const { t, language, errorMessage } = useI18n();
  const [section, setSection] = useState<Section>(props.initialSection ?? 'general');
  const [system, setSystem] = useState<SystemSettings>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<unknown>();
  const languageId = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [section]);
  useEffect(() => {
    let current = true;
    void client.systemSettings().then((value) => { if (current) setSystem(value); }).catch((e: unknown) => { if (current) setError(e); });
    return () => { current = false; };
  }, [client, section]);
  return <section aria-label={t('settings')} className="settings-screen">
    <h1>{t('settings')}</h1>
    <nav aria-label={t('settings')} className="settings-nav">{sections.map((name) => <button key={name} type="button" aria-current={section === name ? 'page' : undefined}
      onClick={() => { setSection(name); setMessage(''); setError(''); }}>{t(name)}</button>)}</nav>
    <div className="settings-content">
      <h2 ref={heading} tabIndex={-1}>{t(section)}</h2>
      {section === 'general' && <>
        <div className="setting-row"><label htmlFor={languageId}>{t('language')}</label><select id={languageId} value={language} disabled={busy} onChange={(event) => {
          const next = event.target.value as Language;
          setBusy(true); setError(''); setMessage('');
          void client.saveUiPreferences({ language: next }).then(() => { setLanguage(next); setMessage(translate(next, 'saved')); })
            .catch((e: unknown) => setError(e)).finally(() => setBusy(false));
        }}><option value="en">{t('english')}</option><option value="fr">{t('french')}</option></select></div>
        <section aria-label={t('shortcuts')}><h4>{t('shortcuts')}</h4><ShortcutList /></section>
      </>}
      {section === 'audio' && <><Permissions client={client} system={system} onUpdate={setSystem} /><AudioTest {...props} /></>}
      {section === 'transcription' && <><RecordingPreferences client={client} section="transcription" /><Models models={props.models} onDownload={props.onDownload} system={system} /></>}
      {section === 'ai' && <><RecordingPreferences client={client} section="ai" /><Providers client={client} /><AiUsage client={client} /></>}
      {section === 'calendar' && <CalendarSettings client={client} system={system} onUpdate={setSystem} />}
      {section === 'privacy' && <PrivacyData client={client} />}
      {section === 'storage' && <Storage client={client} system={system} onChanged={props.onChanged} />}
      {section === 'about' && <><p>Interline {system?.version ?? t('unknown')}</p><p>{t('license')}</p>
        {inTauri() && <UpdateCheck check={() => invoke<string | null>('check_update')} install={() => invoke<void>('install_update')} />}</>}
      {message && <p role="status">{message}</p>}{Boolean(error) && <p role="alert">{errorMessage(error)}</p>}
    </div>
  </section>;
}
