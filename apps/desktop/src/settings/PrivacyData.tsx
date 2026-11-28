import { useI18n } from '../i18n/useI18n';
import { useCallback, useEffect, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { inTauri, type CoreClient } from '../coreClient';
import { Privacy } from './Privacy';
import { FileVaultNotice, type FileVaultState } from './FileVaultNotice';

export function PrivacyData({ client }: { client: CoreClient }) {
  const { t } = useI18n();
  const [fileVault, setFileVault] = useState<FileVaultState>('unknown');
  useEffect(() => {
    if (inTauri()) void invoke<FileVaultState>('filevault_status').then(setFileVault).catch(() => setFileVault('unknown'));
  }, []);
  const privacy = useCallback(() => client.privacy(), [client]);
  return <section aria-label={t('privacy_data')}>
    <FileVaultNotice state={fileVault} />
    <Privacy load={privacy} />
  </section>;
}
