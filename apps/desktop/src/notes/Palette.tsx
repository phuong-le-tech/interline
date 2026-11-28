import { useI18n } from '../i18n/useI18n';
import { Dialog } from '../ui/Dialog';
import { useEffect, useState } from 'react';
import { CoreClient, type SearchHit } from '../coreClient';

interface Props {
  client: CoreClient;
  onClose: () => void;
  onOpenMeeting: (meetingId: string, segmentId?: number) => void;
  onOpenSettings?: () => void;
}

type Row = { key: string; group: 'actions' | 'meetings' | 'passages'; label: string; open: () => void };

/** D12: one field, results in three groups (Actions with an empty query, Meetings = notes, Passages = transcript). */
export function Palette({ client, onClose, onOpenMeeting, onOpenSettings }: Props) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchHit[]>([]);
  const [selected, setSelected] = useState(-1);

  useEffect(() => {
    if (query.length < 2) {
      setResults([]);
      return;
    }
    const timer = setTimeout(() => {
      void client.search(query).then((r) => setResults(r.results)).catch(() => setResults([]));
    }, 150);
    return () => clearTimeout(timer);
  }, [query, client]);

  const hitRow = (hit: SearchHit): Row => ({
    key: `${hit.type}-${hit.id}`,
    group: hit.type === 'segment' ? 'passages' : 'meetings',
    label: hit.snippet.replace(/[«»]/g, ''),
    open: () => onOpenMeeting(hit.meeting_id, hit.type === 'segment' ? Number(hit.id) : undefined),
  });
  const rows: Row[] = query.length < 2
    ? (onOpenSettings ? [{ key: 'settings', group: 'actions', label: t('settings'), open: onOpenSettings }] : [])
    : [...results.filter((h) => h.type !== 'segment'), ...results.filter((h) => h.type === 'segment')].map(hitRow);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelected((i) => Math.min(i + 1, rows.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelected((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      rows[selected]?.open();
    }
  };

  const groupLabel = { actions: t('group_actions'), meetings: t('meetings'), passages: t('group_passages') };
  return (
    <Dialog label={t('search')} onCancel={onClose} className="palette-dialog" initialFocus="input">
      <div className="palette">
        <input
          type="text"
          role="combobox"
          aria-expanded={rows.length > 0}
          aria-controls="search-results"
          aria-autocomplete="list"
          aria-activedescendant={selected >= 0 && rows[selected] ? `search-result-${selected}` : undefined}
          placeholder={t('search_placeholder')}
          value={query}
          onChange={(e) => { setQuery(e.target.value); setSelected(-1); }}
          onKeyDown={handleKeyDown}
          aria-label={t('search_label')}
        />
        {query.length >= 2 && results.length === 0 && <p className="palette-empty">{t('no_results')}</p>}
        <p className="sr-only" aria-live="polite">{results.length} {t('search_results')}</p>
        <ul id="search-results" role="listbox" aria-label={t('search_results')}>
          {rows.map((row, index) => (
            <li key={row.key} role="presentation">
              {rows[index - 1]?.group !== row.group && <span className="palette-group mono">{groupLabel[row.group]}</span>}
              <div id={`search-result-${index}`} role="option" aria-selected={index === selected} tabIndex={-1} onClick={row.open}>
                {row.label}
              </div>
            </li>
          ))}
        </ul>
        <div className="palette-foot">
          <p className="palette-hints mono" aria-hidden="true">{t('palette_hints')}</p>
          <button type="button" className="btn-quiet" onClick={onClose}>{t('dismiss')}</button>
        </div>
      </div>
    </Dialog>
  );
}
