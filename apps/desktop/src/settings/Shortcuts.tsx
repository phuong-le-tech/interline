import { useI18n } from '../i18n/useI18n';
import { detectPlatform, modifierGlyph } from '../platform';
import { Dialog } from '../ui/Dialog';

/** One list for Settings > General and the Mod+/ dialog (A4). */
export function ShortcutList() {
  const { t } = useI18n();
  const mod = modifierGlyph(detectPlatform(navigator));
  const rows: [string[], string][] = [
    [[`${mod}Shift+R`], `${t('record')} / ${t('stop')}`],
    [[`${mod}Shift+P`], `${t('pause')} / ${t('resume')}`],
    [[`${mod}K`], t('shortcut_search')],
    [[`${mod}/`], t('shortcut_list')],
    [['Esc'], t('shortcut_close')],
    [['Tab'], t('shortcut_next')],
  ];
  return <dl className="shortcut-list">{rows.map(([keys, label]) => <div key={label}>
    <dt>{keys.map((key) => <kbd className="key" key={key}>{key}</kbd>)}</dt><dd>{label}</dd>
  </div>)}</dl>;
}

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  const { t } = useI18n();
  return <Dialog label={t('shortcuts')} onCancel={onClose}>
    <h2>{t('shortcuts')}</h2>
    <ShortcutList />
    <div className="dialog-actions"><button type="button" onClick={onClose}>{t('dismiss')}</button></div>
  </Dialog>;
}
