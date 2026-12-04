import { useI18n } from '../i18n/useI18n';
import { Dialog } from '../ui/Dialog';
import { useId, useRef, useState } from 'react';

export function DeleteConfirmation({ title, permanent, onConfirm, onCancel }: {
  title: string; permanent: boolean; onConfirm: () => Promise<void>; onCancel: () => void;
}) {
  const { t, errorMessage } = useI18n();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  const submitting = useRef(false);
  return <Dialog labelledBy={id} describedBy={`${id}-description`} onCancel={() => { if (!submitting.current) onCancel(); }}>
    <h2 id={id}>{permanent ? t('permanently_delete') : t('move_trash')}: {title}</h2>
    <p id={`${id}-description`}>{permanent
      ? t('erase_description')
      : t('trash_description')}</p>
    {Boolean(error) && <p role="alert">{errorMessage(error)}</p>}
    <div className="dialog-actions">
    <button type="button" className="btn-quiet" disabled={busy} onClick={onCancel}>{t('cancel')}</button>
    <button type="button" className="btn-destructive" disabled={busy} onClick={() => {
      if (submitting.current) return;
      submitting.current = true; setBusy(true); setError('');
      void onConfirm().catch((e: unknown) => setError(e))
        .finally(() => { submitting.current = false; setBusy(false); });
    }}>{permanent ? t('delete_permanently') : t('move_trash')}</button>
    </div>
  </Dialog>;
}
