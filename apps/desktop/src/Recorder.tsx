import { useEffect, useState } from 'react';
import { Meters, type Levels } from './Meters';
import type { LiveTranscript } from './liveState';
import { useI18n } from './i18n/useI18n';
import { Icon } from './ui/Icon';

const SECOND = 1000;
const MINUTE = 60;
const HOUR = 3600;
const pad = (value: number) => String(value).padStart(2, '0');

export function formatElapsed(seconds: number): string {
  const h = Math.floor(seconds / HOUR);
  const m = Math.floor((seconds % HOUR) / MINUTE);
  return `${h > 0 ? `${h}:${pad(m)}` : pad(m)}:${pad(seconds % MINUTE)}`;
}

/** The recorder pill (R1): fixed at the bottom centre while a capture is active. Brick is the live hue. */
export function Recorder({ levels, canStop, canPause = canStop, onStop, paused = false, onPause, onResume, elapsedMs, atWallMs }: {
  levels: Levels; canStop: boolean; onStop: () => void; paused?: boolean;
  canPause?: boolean; onPause?: () => void; onResume?: () => void; elapsedMs?: number; atWallMs?: number;
}) {
  const { t } = useI18n();
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    const started = atWallMs ?? Date.now();
    const base = elapsedMs ?? 0;
    const update = () => setElapsed(Math.floor((base + (paused ? 0 : Date.now() - started)) / SECOND));
    update();
    if (paused) return;
    const id = setInterval(update, SECOND);
    return () => clearInterval(id);
  }, [paused, elapsedMs, atWallMs]);
  return (
    <div className={`recorder motion-enter${paused ? ' paused' : ''}`}>
      <span className="rec-dot" aria-hidden="true" />
      <time className="rec-timer tnum" aria-label={t('recording_time')}>{formatElapsed(elapsed)}</time>
      <Meters levels={levels} />
      <span className="recorder-divider" aria-hidden="true" />
      <button type="button" className="btn-quiet pause-button" aria-label={t(paused ? 'resume' : 'pause')} aria-pressed={paused}
        onClick={paused ? onResume : onPause} disabled={!canPause}>
        <Icon name={paused ? 'play' : 'pause'} />
      </button>
      {paused && <span role="status">{t('paused_privacy')}</span>}
      <button type="button" className="btn-primary finish" onClick={onStop} disabled={!canStop}>{t('finish')}<Icon name="arrow" /></button>
    </div>
  );
}

/** The transcript rail (R4/R5): 48 px with a vertical count when closed, a 224 px column when open. Rows keep aria-live and aria-busy. */
export function TranscriptPeek({ transcript }: { transcript: LiveTranscript }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const count = transcript.rows.length;
  return (
    <aside className={`peek${open ? ' open' : ''}`} aria-label={t('transcript')}>
      <div className="peek-head">
        <button type="button" className="btn-quiet peek-toggle" aria-expanded={open} aria-label={t(open ? 'peek_collapse' : 'peek_expand')} onClick={() => setOpen(!open)}>
          <Icon name={open ? 'close' : 'expand'} />
        </button>
        <span className="peek-count mono">{t('transcript')} · {t('segments_count', { count })}</span>
      </div>
      <ul aria-label={t('transcript')} aria-live="polite" hidden={!open}>
        {transcript.rows.map((row) => (
          <li key={row.key} aria-busy={!row.final} className={row.final ? undefined : 'partial'}>
            <strong>{row.speaker}</strong> {row.text}
          </li>
        ))}
      </ul>
    </aside>
  );
}
