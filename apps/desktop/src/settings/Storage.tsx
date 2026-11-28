import { useCallback } from 'react';
import type { CoreClient, SystemSettings } from '../coreClient';
import { useI18n } from '../i18n/useI18n';
import { formatBytes } from '../liveState';
import { Retention } from './Retention';
import { Trash } from './Trash';

/** Settings > Storage: disk usage, audio retention and the trash together (D8). */
export function Storage({ client, system, onChanged }: { client: CoreClient; system?: SystemSettings; onChanged: () => void }) {
  const { t } = useI18n();
  const retention = useCallback(() => client.retention(), [client]);
  const trash = useCallback(() => client.trash(), [client]);
  return <>
    {system && <dl className="storage-usage">
      <div><dt>{t('audio')}</dt><dd>{t('audio_used', { size: formatBytes(system.audio_bytes) })}</dd></div>
      <div><dt>{t('models')}</dt><dd>{t('models_used', { size: formatBytes(system.model_bytes) })}</dd></div>
      <div><dt>{t('storage')}</dt><dd>{t('disk_free', { size: formatBytes(system.free_bytes) })}</dd></div>
    </dl>}
    <Retention load={retention} save={(value) => client.setRetention(value)} />
    <Trash load={trash} restore={(id) => client.restoreMeeting(id)} erase={(id) => client.eraseMeeting(id)} onChanged={onChanged} />
  </>;
}
