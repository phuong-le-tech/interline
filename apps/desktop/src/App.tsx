import { listen } from '@tauri-apps/api/event';
import { recordingControl } from './recordingControl';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { CoreClient, inTauri, waitForEndpoint, type CoreEvent, type Meeting, type ModelView, type UiPreferences } from './coreClient';
import {
  EMPTY_TRANSCRIPT,
  CALENDAR_SETTINGS_URI,
  MICROPHONE_SETTINGS_URI,
  SYSTEM_AUDIO_SETTINGS_URI,
  applyLiveEvent,
  barState,
  type PermissionKind,
  type LiveTranscript,
} from './liveState';
import type { Levels } from './Meters';
import { Recorder, TranscriptPeek } from './Recorder';
import { MeetingFeed, greetingKey, stateTone } from './Feed';
import { Icon } from './ui/Icon';
import { Models } from './Models';
import { PermissionBanner } from './PermissionBanner';
import { Notes } from './notes/Notes';
import { Palette } from './notes/Palette';
import { Today } from './Today';
import { Consent } from './Consent';
import { Settings, type SettingsSection } from './settings/Settings';
import { Onboarding } from './Onboarding';
import { setLanguage, detectLanguage, useI18n, stateLabel } from './i18n/useI18n';
import { DeleteConfirmation } from './settings/DeleteConfirmation';
import { trayState } from './trayState';
import { Banner } from './ui/Banner';
import { ShortcutsDialog } from './settings/Shortcuts';
import { Shell } from './shell/Shell';

const SLOW_START_MS = 1500;
const ACTIVE_STATES = new Set(['starting', 'recording', 'paused', 'degraded', 'processing']);
const PERMISSION_MISSING = 'permission_missing';
const MODEL_MISSING = 'model_missing';
const SILENT_LEVELS: Levels = { mic: 0, system: 0 };

const MAX_RECONNECT_BACKOFF_MS = 8000;
/** The feed entrance plays on first load only (choreography), never when returning to it. */
let feedEntered = false;

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

export function App() {
  const { t, errorMessage, language } = useI18n();
  const [feedEntrance] = useState(() => !feedEntered);
  useEffect(() => { feedEntered = true; }, []);
  const translation = useRef(t);
  translation.current = t;
  const [sttLanguage, setSttLanguage] = useState<string>();
  const [preferences, setPreferences] = useState<UiPreferences>();
  const [client, setClient] = useState<CoreClient>();
  const [slowStart, setSlowStart] = useState(false);
  const [meetings, setMeetings] = useState<Meeting[]>([]);
  const [transcript, setTranscript] = useState<LiveTranscript>(EMPTY_TRANSCRIPT);
  const [models, setModels] = useState<ModelView[]>([]);
  const [levels, setLevels] = useState<Levels>(SILENT_LEVELS);
  const [banners, setBanners] = useState<Partial<Record<PermissionKind, string>>>({});
  const [state, setState] = useState('idle');
  const [recordingClock, setRecordingClock] = useState<{ elapsedMs: number; timelineMs: number; atWallMs: number }>();
  const [controlPending, setControlPending] = useState(false);
  const [error, setError] = useState<unknown>();
  const [view, setView] = useState<'live' | 'models' | 'notes' | 'settings'>('live');
  const [settingsSection, setSettingsSection] = useState<SettingsSection>();
  const [selectedMeetingId, setSelectedMeetingId] = useState<string>();
  const [highlightedSegmentId, setHighlightedSegmentId] = useState<number | undefined>();
  const [coreAlive, setCoreAlive] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [upcoming, setUpcoming] = useState<{ eventId: string; title: string }>();
  const [consentMeetingId, setConsentMeetingId] = useState<string | null>();
  const [deleting, setDeleting] = useState<Meeting>();
  const settingsButton = useRef<HTMLButtonElement>(null);
  const preparingRecording = useRef(false);
  const resumableDownloads = useRef(new Set<string>());
  const recordingMeeting = useRef('');

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => setSlowStart(true), SLOW_START_MS);
    void waitForEndpoint(controller.signal).then((endpoint) => {
      clearTimeout(timer);
      if (endpoint) {
        setClient(new CoreClient(endpoint));
        setCoreAlive(true);
      }
    });
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, []);

  useEffect(() => {
    if (!client) return;
    let alive = true;
    void client.uiPreferences().then(async (value) => {
      const language = value.language || detectLanguage(navigator.language);
      if (!value.language) await client.saveUiPreferences({ language });
      if (alive) { setLanguage(language); setPreferences({ ...value, language }); }
    }).catch((e: unknown) => { if (alive) setError(e); });
    return () => { alive = false; };
  }, [client]);

  const meetingRefresh = useRef(0);
  const refreshMeetings = useCallback(async (core: CoreClient) => {
    const request = ++meetingRefresh.current;
    const fresh = await core.meetings();
    if (request === meetingRefresh.current) setMeetings(fresh);
  }, []);

  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    let reconnectBackoff = 1000;
    const onEvent = (event: CoreEvent) => {
      const data = event.data;
      switch (event.name) {
        case 'recording.state':
          setMeetings((current) => current.map((meeting) => meeting.id === data.meetingId ? { ...meeting, status: text(data.state) } : meeting));
          recordingMeeting.current = text(data.meetingId);
          setState(text(data.state));
          setControlPending(false);
          if (typeof data.elapsedMs === 'number' && typeof data.timelineMs === 'number' && typeof data.atWallMs === 'number') {
            setRecordingClock({ elapsedMs: data.elapsedMs, timelineMs: data.timelineMs, atWallMs: data.atWallMs });
          }
          if (data.state !== 'recording' && data.state !== 'degraded') setLevels(SILENT_LEVELS);
          void refreshMeetings(client);
          break;
        case 'level': {
          const rms = Number(data.rms);
          setLevels((current) => (data.stream === 'system' ? { ...current, system: rms } : { ...current, mic: rms }));
          break;
        }
        case 'stt.partial':
        case 'stt.final':
        case 'transcript.suppressed':
          setTranscript((current) => applyLiveEvent(current, event.name, data));
          break;
        case 'calendar.denied':
          setBanners((current) => ({ ...current, calendar: CALENDAR_SETTINGS_URI }));
          break;
        case 'calendar.granted':
          setBanners((current) => {
            const next = { ...current };
            delete next.calendar;
            return next;
          });
          break;
        case 'permission.denied': {
          const kind: PermissionKind = data.permission === 'calendar' ? 'calendar' : data.permission === 'microphone' ? 'microphone' : 'system_audio';
          const fallback = kind === 'calendar' ? CALENDAR_SETTINGS_URI : kind === 'microphone' ? MICROPHONE_SETTINGS_URI : SYSTEM_AUDIO_SETTINGS_URI;
          setBanners((current) => ({ ...current, [kind]: text(data.settings_uri) || fallback }));
          break;
        }
        case 'recording.error':
        case 'capture.unavailable':
          if (data.code === PERMISSION_MISSING) {
            setBanners((current) => ({ ...current, system_audio: SYSTEM_AUDIO_SETTINGS_URI }));
          } else {
            setError({ code: data.code });
          }
          break;
        case 'calendar.upcoming': {
          const title = text(data.title);
          setUpcoming({ eventId: text(data.eventId), title });
          if (inTauri()) void invoke('notify', { title, body: translation.current('starts_soon') }).catch(() => undefined);
          break;
        }
        case 'model.download':
          setModels((current) => current.map((m) => (m.id === data.id ? (data as unknown as ModelView) : m)));
          break;
      }
    };
    const keepAlive = () => {
      setCoreAlive(true);
      reconnectBackoff = 1000;
    };
    const runSubscribe = async () => {
      while (!controller.signal.aborted) {
        try {
          await client.subscribe((event) => {
            keepAlive();
            onEvent(event);
          }, controller.signal);
        } catch {
          if (controller.signal.aborted) return;
        }
        setCoreAlive(false);
        await new Promise((done) => setTimeout(done, reconnectBackoff));
        reconnectBackoff = Math.min(reconnectBackoff * 2, MAX_RECONNECT_BACKOFF_MS);
      }
    };
    void runSubscribe();
    void refreshMeetings(client).catch((e: unknown) => setError(e));
    void client.models().then(setModels).catch((e: unknown) => setError(e));
    return () => controller.abort();
  }, [client, refreshMeetings]);

  useEffect(() => {
    if (!client) return;
    const controller = new AbortController();
    const heartbeat = async () => {
      try {
        await client.meetings();
        setCoreAlive(true);
      } catch {
        setCoreAlive(false);
      }
    };
    heartbeat();
    const id = setInterval(heartbeat, 2000);
    return () => {
      controller.abort();
      clearInterval(id);
    };
  }, [client]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((open) => !open);
      }
      if (e.key === 'Escape') setPaletteOpen(false);
      if ((e.metaKey || e.ctrlKey) && e.key === '/') { e.preventDefault(); setShortcutsOpen((open) => !open); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const status = useMemo(() => barState(state), [state]);
  const breadcrumb = view === 'settings' ? [t('settings')] : view === 'models' ? [t('home'), t('models')] : view === 'notes' ? [t('home'), t('notes')] : [t('home')];
  const busy = ACTIVE_STATES.has(state);
  const tray = trayState(state, banners);
  const lastTray = useRef<string>(undefined);

  useEffect(() => {
    const key = `${language}:${tray}:${state}`;
    if (!inTauri() || lastTray.current === key) return;
    lastTray.current = key;
    void invoke('set_tray_state', { state: tray, recordingState: state, language }).catch(setError);
  }, [tray, state, language]);

  const record = async () => {
    if (!client || preparingRecording.current || consentMeetingId !== undefined || busy) return;
    preparingRecording.current = true;
    setError(undefined);
    try {
      const settings = await client.consentSettings();
      const id = selectedMeetingId;
      const currentMeetings = await client.meetings();
      setMeetings(currentMeetings);
      const meeting = currentMeetings.find((meeting) => meeting.id === id);
      if (id && !meeting) throw new Error(t('unknown_meeting'));
      if (settings.reminder_enabled && meeting?.consentAckAt == null) {
        setConsentMeetingId(id ?? null);
      } else {
        await startRecording(id ?? (await client.createMeeting(t('untitled'))).id);
      }
    } catch (e) {
      setError(e);
    } finally {
      preparingRecording.current = false;
    }
  };

  const startRecording = async (meetingId: string) => {
    if (!client) return;
    setSelectedMeetingId(meetingId);
    setHighlightedSegmentId(undefined);
    setView('notes'); // The note is the recording surface (prototype screen 02).
    setBanners({});
    setTranscript(EMPTY_TRANSCRIPT);
    setState('starting');
    try {
      const defaults = await client.uiPreferences();
      await client.startRecording(meetingId, sttLanguage ?? defaults.stt_language);
      await refreshMeetings(client);
    } catch (e) {
      setState('failed');
      setError(e);
      if ((e as { code?: string }).code === MODEL_MISSING) setView('models');
    }
  };

  const stop = async () => {
    if (!client) return;
    try {
      await client.stopRecording();
    } catch (e) {
      setError(e);
    }
  };

  const shellControl = useRef((action: string) => { void action; });
  const pauseOrResume = async (resume: boolean) => {
    if (!client || controlPending) return;
    setControlPending(true);
    try { await (resume ? client.resumeRecording() : client.pauseRecording()); }
    catch (e) { setControlPending(false); setError(e); }
  };
  shellControl.current = (action) => {
    if (!preferences?.onboarding_done) return;
    recordingControl(action, state, () => { void record(); }, () => { void stop(); },
      () => { void pauseOrResume(false); }, () => { void pauseOrResume(true); });
  };
  useEffect(() => {
    if (!inTauri()) return;
    const unlisten = listen<string>('recording-control', ({ payload }) => shellControl.current(payload));
    void unlisten.catch(setError);
    return () => { void unlisten.then((dispose) => dispose()).catch(() => undefined); };
  }, []);

  const download = async (id: string) => {
    if (!client) return;
    resumableDownloads.current.add(id);
    setModels((current) => current.map((m) => (m.id === id ? { ...m, state: 'downloading', error: undefined } : m)));
    try {
      await client.downloadModel(id);
    } catch (e) {
      setError(e);
    }
  };

  useEffect(() => {
    if (!client) return;
    for (const model of models) {
      if (model.state === 'installed') resumableDownloads.current.delete(model.id);
      if (model.state !== 'failed' || !resumableDownloads.current.delete(model.id)
        || model.downloadedBytes <= 0 || /checksum|no space|disk full/i.test(model.error ?? '')) continue;
      // shortcut: one automatic resume per explicit download; add bounded backoff if repeated interruptions become common.
      setModels((current) => current.map((value) => value.id === model.id ? { ...value, state: 'downloading', error: undefined } : value));
      void client.downloadModel(model.id).catch((e: unknown) => {
        setError(e);
        setModels((current) => current.map((value) => value.id === model.id && value.state === 'downloading'
          ? { ...value, state: 'failed', error: 'download_failed' } : value));
      });
    }
  }, [client, models]);

  const openMeetingNotes = (id: string, segmentId?: number) => {
    setSttLanguage(undefined);
    setSelectedMeetingId(id);
    setHighlightedSegmentId(segmentId);
    setView('notes');
  };

  const audioTestDisposed = (id: string) => {
    if (recordingMeeting.current === id) setTranscript(EMPTY_TRANSCRIPT);
    if (client) void refreshMeetings(client).catch(setError);
  };

  // The feed header owns the primary Record; on every other view it sits in the top bar. Never both (one control, one name).
  const recordButton = <button type="button" className="btn-primary" onClick={record} disabled={!client || busy}>{t('record')}</button>;
  // Per-meeting transcription language: a quiet choice beside the home Record button; the default lives in Settings.
  const languageChoice = (
    <select className="record-language" aria-label={t('stt_language')} value={sttLanguage ?? ''} disabled={busy} onChange={(event) => setSttLanguage(event.target.value || undefined)}>
      <option value="">{t('default_stt')}</option><option value="auto">{t('stt_auto')}</option><option value="fr">{t('french')}</option><option value="en">{t('english')}</option>
    </select>
  );
  const now = new Date();
  const openTrash = () => { setSettingsSection('storage'); setView('settings'); };

  const bannerStack = (
    <div className="banner-stack">
      {status === 'capture restarting' && <Banner role="alert">{t('capture_restarting')}</Banner>}
      {(Object.entries(banners) as [PermissionKind, string][]).map(([kind, uri]) => (
        <PermissionBanner key={kind} kind={kind} settingsUri={uri} />
      ))}
      {Boolean(error) && <Banner tone="error" role="alert">{errorMessage(error)}</Banner>}
    </div>
  );

  // D9: onboarding owns the whole window, with no rail or recorder controls behind it.
  if (client && preferences && !preferences.onboarding_done) {
    return (
      <Onboarding client={client} models={models} onDownload={(id) => { void download(id); }} levels={levels} active={busy}
        onTestDisposed={audioTestDisposed} onError={setError} onChanged={() => { void refreshMeetings(client); }}
        onComplete={() => setPreferences({ ...preferences, onboarding_done: true })}>{bannerStack}</Onboarding>
    );
  }

  return (
    <>
    <Shell
      view={view}
      destination={view === 'settings' ? 'settings' : 'home'}
      breadcrumb={breadcrumb}
      settingsDisabled={!client}
      settingsRef={settingsButton}
      onNavigate={(destination) => { setSettingsSection(undefined); setView(destination === 'settings' ? 'settings' : 'live'); }}
      onSearch={() => setPaletteOpen(true)}
      actions={(
        <>
          <button type="button" className="btn-quiet" onClick={() => setView(view === 'models' ? 'live' : 'models')}>{t('models')}</button>
          <p role="status" className={`stamp motion-enter chip ${status === 'idle' ? 'chip-neutral' : `chip-${stateTone(state)}`}`}>{stateLabel(status, t)}</p>
          {view !== 'live' && !busy && recordButton}
        </>
      )}>
      {!client && slowStart && <p>{t('starting_app')}</p>}
      {bannerStack}
      {upcoming && client && (
        <Banner tone="owed" role="status">
          <Icon name="calendar" />
          <span className="mono">{t('up_next')}</span>
          <span aria-label={t('upcoming_meeting')}>{upcoming.title} {t('starts_soon')}</span>
          <button type="button" onClick={() => {
            void client.meetingFromEvent(upcoming.eventId).then(({ id }) => { setUpcoming(undefined); void refreshMeetings(client); openMeetingNotes(id); }).catch((e: unknown) => setError(e));
          }}>{t('take_notes')}</button>
          <button type="button" className="btn-quiet" onClick={() => setUpcoming(undefined)}>{t('dismiss')}</button>
        </Banner>
      )}
      {view === 'settings' && client ? (
        <Settings initialSection={settingsSection} client={client} models={models} onDownload={(id) => { void download(id); }} levels={levels} active={busy}
          onTestDisposed={audioTestDisposed} onError={setError} onChanged={() => { void refreshMeetings(client); }} />
      ) : view === 'models' ? (
        <Models page models={models} onDownload={(id) => void download(id)} />
      ) : view === 'notes' && selectedMeetingId ? (
        <Notes client={client!} meetingId={selectedMeetingId} coreAlive={coreAlive} highlightedSegmentId={highlightedSegmentId} meeting={meetings.find((m) => m.id === selectedMeetingId)}
          anchorTime={selectedMeetingId === recordingMeeting.current && recordingClock && busy
            ? () => recordingClock.timelineMs + (state === 'paused' ? 0 : Math.max(0, Date.now() - recordingClock.atWallMs)) : undefined} />
      ) : (
        <div className={`feed${feedEntrance ? ' motion-enter' : ''}`}>
          <header className="feed-head">
            <div>
              <p className="mono feed-date">{now.toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
              <h1>{t(greetingKey(now.getHours()))}</h1>
            </div>
            <div className="feed-record">{languageChoice}{recordButton}</div>
          </header>
          {client && (
            <Today client={client} onOpenTrash={openTrash} onOpenMeeting={(id) => { void refreshMeetings(client); openMeetingNotes(id); }}>
              <MeetingFeed client={client} meetings={meetings} busy={busy} onOpen={(id) => openMeetingNotes(id)} onDelete={setDeleting} />
            </Today>
          )}
        </div>
      )}
      {deleting && client && <DeleteConfirmation title={deleting.title || t('untitled')} permanent={false} onCancel={() => setDeleting(undefined)} onConfirm={async () => {
        await client.deleteMeeting(deleting.id);
        if (selectedMeetingId === deleting.id) setSelectedMeetingId(undefined);
        await refreshMeetings(client); setDeleting(undefined); requestAnimationFrame(() => settingsButton.current?.focus());
      }} />}
      {paletteOpen && client && (
        <Palette
          onOpenSettings={() => { setSettingsSection(undefined); setView('settings'); setPaletteOpen(false); }}
          client={client}
          onClose={() => setPaletteOpen(false)}
          onOpenMeeting={(id: string, segmentId?: number) => {
            setSelectedMeetingId(id);
            setHighlightedSegmentId(segmentId);
            setView('notes');
            setPaletteOpen(false);
          }}
        />
      )}
      {shortcutsOpen && <ShortcutsDialog onClose={() => setShortcutsOpen(false)} />}
      {consentMeetingId !== undefined && client && (
        <Consent locale={document.documentElement.lang || navigator.language}
          onCancel={() => setConsentMeetingId(undefined)}
          onContinue={async (doNotRemind) => {
            const id = consentMeetingId ?? (await client.createMeeting(t('untitled'))).id;
            setConsentMeetingId(id);
            setSelectedMeetingId(id);
            await client.acknowledgeConsent(id);
            if (doNotRemind) await client.setConsentReminder(false);
            setConsentMeetingId(undefined);
            await startRecording(id);
          }} />
      )}
    </Shell>
    {busy && (
      <>
      <TranscriptPeek transcript={transcript} />
      <div className="recorder-dock">
        <Recorder levels={levels} canStop={!!client && (state === 'recording' || state === 'paused')} canPause={!controlPending && (state === 'recording' || state === 'paused')}
          paused={state === 'paused'} elapsedMs={recordingClock?.elapsedMs} atWallMs={recordingClock?.atWallMs}
          onPause={() => void pauseOrResume(false)} onResume={() => void pauseOrResume(true)} onStop={() => void stop()} />
      </div>
      </>
    )}
    </>
  );
}
