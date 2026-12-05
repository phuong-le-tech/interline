import { useEffect, useState } from 'react';
import type { AiRun, CoreClient, UiPreferences } from '../coreClient';
import { useI18n } from '../i18n/useI18n';

export function RecordingPreferences({ client, section }: { client: CoreClient; section: 'ai' | 'transcription' }) {
  const { t, errorMessage } = useI18n();
  const [value, setValue] = useState<UiPreferences>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  useEffect(() => { let alive = true; void client.uiPreferences().then((next) => { if (alive) setValue(next); }).catch(setError); return () => { alive = false; }; }, [client]);
  const save = async (change: Partial<UiPreferences>) => {
    setBusy(true); setError(undefined);
    try { setValue(await client.saveUiPreferences(change)); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  return <section>
    {value && (section === 'ai' ? <>
      <label><input type="checkbox" checked={value.auto_enhance} disabled={busy} onChange={(e) => { void save({ auto_enhance: e.target.checked }); }} />{t('auto_enhance')}</label>
      <p>{t('auto_enhance_privacy')}</p>
    </> : <label>{t('stt_language')}<select value={value.stt_language} disabled={busy} onChange={(e) => { void save({ stt_language: e.target.value }); }}>
      <option value="auto">{t('stt_auto')}</option><option value="fr">{t('french')}</option><option value="en">{t('english')}</option>
    </select></label>)}
    {Boolean(error) && <p role="alert">{errorMessage(error)}</p>}
  </section>;
}

export function AiUsage({ client }: { client: CoreClient }) {
  const { t, errorMessage } = useI18n();
  const [runs, setRuns] = useState<AiRun[]>();
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    let alive = true;
    void client.meetings().then((meetings) => Promise.all(meetings.map((meeting) => client.aiRuns(meeting.id))))
      .then((values) => { if (alive) setRuns(values.flat()); }).catch((e: unknown) => { if (alive) setError(e); });
    return () => { alive = false; };
  }, [client]);
  return <section aria-label={t('ai_usage')}><h3>{t('ai_usage')}</h3>
    {runs && <ul>{runs.map((run) => <li key={run.id}>{run.model}: {run.input_tokens ?? '?'} / {run.output_tokens ?? '?'} {t('token_count')}, {t('estimated_cost')}: {run.cost_estimate_usd == null ? t('unknown_cost') : run.cost_estimate_usd.toFixed(6)}</li>)}</ul>}
    {Boolean(error) && <p role="alert">{errorMessage(error)}</p>}
  </section>;
}
