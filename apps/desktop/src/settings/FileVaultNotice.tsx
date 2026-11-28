import { useI18n } from '../i18n/useI18n';
import { Banner } from '../ui/Banner';
export type FileVaultState = 'on' | 'off' | 'unknown';

export function FileVaultNotice({ state }: { state: FileVaultState }) {
  const { t } = useI18n();
  if (state === 'on') return null;
  return <Banner tone="owed" role="status"><p><strong>{t(state === 'off' ? 'filevault_off' : 'filevault_unknown')}</strong>{' '}
    {t('filevault_description')}</p>
  </Banner>;
}
