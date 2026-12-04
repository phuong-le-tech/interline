import { useEffect, useState } from 'react';
import type { CoreClient, Meeting } from './coreClient';
import { stateLabel, useI18n, type MessageKey } from './i18n/useI18n';

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const NOON = 12;
const EVENING = 18;
const LIVE = new Set(['starting', 'recording', 'degraded', 'processing', 'failed']);
const READY = new Set(['done', 'recovered']);

export function greetingKey(hour: number): MessageKey {
  return hour < NOON ? 'greeting_morning' : hour < EVENING ? 'greeting_afternoon' : 'greeting_evening';
}

/** Brick for live or failed, petrol for ready, ochre-ink for a draft or anything not started. */
export function stateTone(status: string): 'signal' | 'petrol' | 'ochre' {
  return LIVE.has(status) ? 'signal' : READY.has(status) ? 'petrol' : 'ochre';
}

const dayStart = (ms: number) => new Date(new Date(ms).setHours(0, 0, 0, 0)).getTime();

/** Meetings keep the API order; a divider marks each change of day. A meeting that never started counts as today. */
export function groupByDay(meetings: Meeting[], now = Date.now()): { day: number; meetings: Meeting[] }[] {
  const today = dayStart(now);
  const groups: { day: number; meetings: Meeting[] }[] = [];
  for (const meeting of meetings) {
    const day = meeting.startedAt == null ? today : dayStart(meeting.startedAt);
    const last = groups.at(-1);
    if (last?.day === day) last.meetings.push(meeting);
    else groups.push({ day, meetings: [meeting] });
  }
  return groups;
}

/** D3: the first line the user wrote, never invented text. Nothing for an empty note. */
export function firstUserLine(blocks: { origin: string; plain_text: string }[]): string | undefined {
  for (const block of blocks) {
    if (block.origin !== 'user') continue;
    const line = block.plain_text.split('\n').map((l) => l.trim()).find(Boolean);
    if (line) return line;
  }
  return undefined;
}

function MeetingCard({ client, meeting, busy, onOpen, onDelete }: {
  client: CoreClient; meeting: Meeting; busy: boolean; onOpen: (id: string) => void; onDelete: (meeting: Meeting) => void;
}) {
  const { t, language } = useI18n();
  const [summary, setSummary] = useState<string>();
  useEffect(() => {
    let alive = true;
    client.blocks(meeting.id).then((blocks) => alive && setSummary(firstUserLine(blocks))).catch(() => undefined);
    return () => { alive = false; };
  }, [client, meeting.id, meeting.status]);
  const tone = stateTone(meeting.status);
  const minutes = meeting.startedAt != null && meeting.endedAt != null ? Math.max(1, Math.round((meeting.endedAt - meeting.startedAt) / MINUTE_MS)) : undefined;
  return (
    <li className="card" data-tone={tone}>
      <div className="card-head">
        {meeting.startedAt != null && (
          <time className="mono" dateTime={new Date(meeting.startedAt).toISOString()}>
            {new Date(meeting.startedAt).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}
          </time>
        )}
        <span className="card-actions">
          <button type="button" className="btn-quiet card-open" onClick={() => onOpen(meeting.id)} aria-label={t('open_notes')}>{t('notes')}</button>
          <button type="button" className="btn-quiet" disabled={busy} aria-label={t('delete_named', { name: meeting.title || t('untitled') })} onClick={() => onDelete(meeting)}>{t('delete')}</button>
        </span>{' '}
        <span className={`chip chip-${tone}`}>{stateLabel(meeting.status, t)}</span>
      </div>{' '}
      <div className="card-copy">
        <div className="card-text">
          <p className="card-title">{meeting.title || meeting.id.slice(0, 8)}</p>
          {summary && <p className="card-summary">{summary}</p>}
        </div>
        {minutes != null && <span className="chip-duration mono">{new Intl.NumberFormat(language, { style: 'unit', unit: 'minute', unitDisplay: 'narrow' }).format(minutes)}</span>}
      </div>
    </li>
  );
}

/** The dated feed. One list named Meetings, a quiet divider per day (the Today heading is the first one). */
export function MeetingFeed({ client, meetings, busy, onOpen, onDelete }: {
  client: CoreClient; meetings: Meeting[]; busy: boolean; onOpen: (id: string) => void; onDelete: (meeting: Meeting) => void;
}) {
  const { t, language } = useI18n();
  if (meetings.length === 0) return <p className="feed-empty">{t('empty_feed')}</p>;
  const today = dayStart(Date.now());
  const label = (day: number) => day === today ? undefined : day === today - DAY_MS ? t('yesterday')
    : new Date(day).toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' });
  return (
    <ul aria-label={t('meetings')} className="feed-list">
      {groupByDay(meetings).flatMap((group) => [
        label(group.day) && <li key={`d${group.day}`} role="presentation" className="day-divider mono">{label(group.day)}</li>,
        ...group.meetings.map((meeting) => <MeetingCard key={meeting.id} client={client} meeting={meeting} busy={busy} onOpen={onOpen} onDelete={onDelete} />),
      ])}
    </ul>
  );
}
