import { useI18n } from '../i18n/useI18n';
import { Segmented } from '../ui/Segmented';

export type Mode = 'mine' | 'enhanced';

interface Props {
  mode: Mode;
  onChange: (mode: Mode) => void;
}

/** D5: Mine / Enhanced as a segmented control; the radiogroup named Version is unchanged. */
export function EnhancedToggle({ mode, onChange }: Props) {
  const { t } = useI18n();
  return <Segmented label={t('version')} value={mode} onChange={onChange}
    options={[{ value: 'mine', label: t('mine') }, { value: 'enhanced', label: t('enhanced') }]} />;
}
