import { useI18n } from './i18n/useI18n';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CalendarEvent, CoreClient } from './coreClient';
import type { ReactNode } from 'react';
import { Icon } from './ui/Icon';

const DAY_MS = 24 * 60 * 60 * 1000;

function todayRange(): [number, number] {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  return [start.getTime(), start.getTime() + DAY_MS];
}

/** Today's events, the calendar link, and manual meetings. The calendar is fetched only when the user asks. */
export function Today({ client, onOpenMeeting, onOpenTrash, children }: { client: CoreClient; onOpenMeeting: (meetingId: string) => void; onOpenTrash?: () => void; children?: ReactNode }) {
  const { t, language, errorMessage } = useI18n();
  const picker = useRef<HTMLInputElement>(null);
  const [importing, setImporting] = useState(false);
  const [host, setHost] = useState<string>();
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [url, setUrl] = useState('');
  const [participants, setParticipants] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<unknown>();
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const source = await client.icsSource();
    setHost(source.configured ? source.host : undefined);
    setEvents(source.configured ? await client.calendarEvents(...todayRange()) : []);
  }, [client]);

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError(undefined);
    try {
      await action();
      await load();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    load().catch((e: unknown) => setError(e));
  }, [load]);

  const connect = () =>
    run(async () => {
      await client.setIcsSource(url);
      await client.syncCalendar();
      setUrl('');
    });

  const open = (action: () => Promise<{ id: string }>) =>
    run(async () => onOpenMeeting((await action()).id));

  const next = events.find((e) => e.starts_at >= Date.now());
  return (
    <section aria-label={t('today')} className="today">
      {next && (
        <div className="next-meeting">
          <Icon name="calendar" />
          <span className="mono next-label">{t('up_next')} · {new Date(next.starts_at).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}</span>
          <span className="next-title">{next.title}</span>
        </div>
      )}
      <div className="meetings-head"><h2>{t('your_meetings')}</h2></div>
      <input ref={picker} type="file" hidden accept=".m4a,.mp3,.wav" aria-label={t('import_audio')} onChange={(e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (!file) return;
        void run(async () => {
          setImporting(true);
          try {
            const { id } = await client.importAudio(file);
            let meeting;
            do {
              await new Promise((resolve) => setTimeout(resolve, 1000));
              meeting = (await client.meetings()).find((item) => item.id === id);
            } while (meeting?.status === 'processing');
            if (meeting?.status !== 'done') throw Object.assign(new Error(t('import_failed')), { code: 'import_failed' });
            onOpenMeeting(id);
          } catch (e) {
            if (e && typeof e === 'object' && 'code' in e && e.code) throw e;
            throw Object.assign(new Error(t('import_failed')), { code: 'import_failed' });
          } finally { setImporting(false); }
        });
      }} />
      {importing && <p role="status">{t('import_processing')}</p>}
      <h3 className="day-heading mono">{t('today')}</h3>
      {Boolean(error) && <p role="alert">{errorMessage(error)}</p>}
      <ul aria-label={t('today_events')} className="today-events">
        {events.map((event) => (
          <li key={event.id} className="event-row">
            <Icon name="calendar" />
            <time className="mono event-time">{new Date(event.starts_at).toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}</time>
            <span className="event-title">{event.title}</span>
            <button type="button" disabled={busy} onClick={() => void open(() => client.meetingFromEvent(event.id))}>
              {t('take_notes')}
            </button>
          </li>
        ))}
      </ul>
      {host && events.length === 0 && <p className="feed-quiet">{t('no_events')}</p>}
      {children}
      <div className="feed-footer">
        <form className="inline-form" onSubmit={(e) => { e.preventDefault(); const t = title.trim(); setTitle(''); void open(async () => { const meeting = await client.createMeeting(t, participants.split('\n').map((name) => name.trim()).filter(Boolean).map((name) => ({ name }))); setParticipants(''); return meeting; }); }}>
          <input aria-label={t('meeting_title')} placeholder={t('meeting_title')} value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea rows={1} aria-label={t('participants_entry')} placeholder={t('participants_short')} value={participants} onChange={(e) => setParticipants(e.target.value)} />
          <button type="submit" disabled={busy || !title.trim()}>{t('new_meeting')}</button>
        </form>
        <button type="button" className="btn-quiet" disabled={busy} onClick={() => picker.current?.click()}>{t('import_audio')}</button>
        {host ? (
          <p className="feed-quiet">
            {t('calendar')}: {host}{' '}
            <button type="button" className="btn-quiet" disabled={busy} onClick={() => void run(() => client.syncCalendar())}>{t('sync')}</button>
            <button type="button" className="btn-quiet" disabled={busy} onClick={() => void run(() => client.removeIcsSource())}>{t('disconnect')}</button>
          </p>
        ) : (
          <details className="feed-calendar">
            <summary>{t('calendar')}</summary>
            <form className="inline-form" onSubmit={(e) => { e.preventDefault(); void connect(); }}>
              <input type="password" autoComplete="off" aria-label={t('calendar_address')} placeholder={t('calendar_address')} value={url} onChange={(e) => setUrl(e.target.value)} />
              <button type="submit" disabled={busy || !url.trim()}>{t('connect_calendar')}</button>
            </form>
          </details>
        )}
        {onOpenTrash && <button type="button" className="btn-quiet trash-link" onClick={onOpenTrash}>{t('trash_link')}</button>}
      </div>
    </section>
  );
}
