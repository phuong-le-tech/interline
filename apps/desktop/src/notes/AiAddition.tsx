import { useI18n } from '../i18n/useI18n';
import React from 'react';
import { CitationChip } from './CitationChip';
import { detectPlatform, modifierGlyph } from '../platform';

export type AiState = 'proposed' | 'accepted' | 'edited';

interface Source {
  segmentId: number;
  label: string;
}

interface Props {
  blockId: string;
  text: string;
  state: AiState;
  sources: Source[];
  onSelectSource: (segmentId: number) => void;
  onAccept?: () => void;
  onEdit?: () => void;
  onDelete?: () => void;
}

export const AiAddition: React.FC<Props> = ({ blockId, text, state, sources, onSelectSource, onAccept, onDelete, onEdit }) => {
  const { t } = useI18n();
  const hintId = `ai-hint-${blockId}`;
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      onAccept?.();
    } else if (e.key === 'Backspace') {
      e.preventDefault();
      onDelete?.();
    }
  };

  return (
    <div
      data-block-id={blockId}
      data-origin="ai"
      data-ai-state={state}
      className="ai-addition"
      tabIndex={0}
      aria-describedby={hintId}
      onKeyDown={handleKeyDown}
    >
      <span className="sr-only">{t('ai_addition')}</span>
      <p>
        {text}
        {state === 'edited' && <span className="edited-mark mono">{t('edited_mark')}</span>}
        {sources.map((s) => (
          <CitationChip key={s.segmentId} segmentId={s.segmentId} label={s.label} onSelect={onSelectSource} />
        ))}
      </p>
      {onEdit && <button type="button" onClick={onEdit} aria-label={t('edit_addition_named', { text })}>{t('edit')}</button>}
      {onAccept && state === 'proposed' && <button type="button" onClick={onAccept} aria-label={t('accept_addition_named', { text })}>{t('accept_addition')}</button>}
      {onDelete && <button type="button" onClick={onDelete} aria-label={t('delete_addition_named', { text })}>{t('delete')}</button>}
      <span id={hintId} className="ai-hint">{t('ai_hint').replace('Mod', modifierGlyph(detectPlatform(navigator)))}</span>
    </div>
  );
};
