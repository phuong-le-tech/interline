import { useEffect, useState } from 'react';
import { Meters, type Levels } from './Meters';
import type { LiveTranscript } from './liveState';
import { useI18n } from './i18n/useI18n';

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
      <button type="button" className="btn-quiet" onClick={paused ? onResume : onPause} disabled={!canPause}>
        {t(paused ? 'resume' : 'pause')}
      </button>
      {paused && <span role="status">{t('paused_privacy')}</span>}
      <button type="button" className="btn-primary" onClick={onStop} disabled={!canStop}>{t('stop')}</button>
    </div>
  );
}

/** The transcript peek (R4/R5): one line when closed, 200 px when open. Live rows keep aria-live and aria-busy. */
export function TranscriptPeek({ transcript }: { transcript: LiveTranscript }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  return (
    <div className={`peek${open ? ' open' : ''}`}>
      <button type="button" className="btn-quiet peek-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t(open ? 'peek_collapse' : 'peek_expand')}
      </button>
      <ul aria-label={t('transcript')} aria-live="polite">
        {transcript.rows.map((row) => (
          <li key={row.key} aria-busy={!row.final} className={row.final ? undefined : 'partial'}>
            <strong>{row.speaker}</strong> {row.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
