import { stateLabel, useI18n } from '../i18n/useI18n';
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CoreClient, type Meeting, type Block, type BlockPayload as ApiBlockPayload, type Provider, type ActionItem, type Template } from '../coreClient';
import { openJournal, replay, submitEdit, type BlockPayload as JournalPayload, type Journal } from './journal';
import { AiAddition } from './AiAddition';
import { EnhancedToggle } from './EnhancedToggle';
import { Brief } from './Brief';
import { Icon } from '../ui/Icon';
import { Dialog } from '../ui/Dialog';
import { CitationChip } from './CitationChip';
import { Banner } from '../ui/Banner';

export type ViewMode = 'mine' | 'enhanced';

interface Props {
  client: CoreClient;
  meetingId: string;
  coreAlive: boolean;
  highlightedSegmentId?: number;
  /** The meeting record, for the paper header. The page still works without it. */
  meeting?: Meeting;
  onCoreDown?: () => void;
  /** Audio uses the session timeline, which includes the pause gap, unlike the visible elapsed timer. */
  anchorTime?: () => number;
}

function apiPayload(journal: JournalPayload): ApiBlockPayload {
  return {
    kind: journal.kind,
    position: journal.position,
    content: journal.content,
    plain_text: journal.plainText,
    anchor_ms: journal.anchorMs,
  };
}

function journalPayload(kind: string, position: string, content: string, plainText: string, anchorMs?: number): JournalPayload {
  return { kind, position, content, plainText, anchorMs };
}

export function Notes({ client, meetingId, coreAlive, highlightedSegmentId, meeting, anchorTime }: Props) {
  const { t, errorMessage, language } = useI18n();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [templateId, setTemplateId] = useState('');
  const [actions, setActions] = useState<ActionItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [withTranscript, setWithTranscript] = useState(false);
  const [copied, setCopied] = useState(false);
  const [draft, setDraft] = useState<Awaited<ReturnType<CoreClient['followUpEmail']>>>();
  const [editing, setEditing] = useState<Block>();
  const [editText, setEditText] = useState('');
  const [briefVersion, setBriefVersion] = useState(0);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [mode, setMode] = useState<ViewMode>('enhanced');
  const [error, setError] = useState<unknown>();
  const [enhancing, setEnhancing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [highlightedSegment, setHighlightedSegment] = useState<number | undefined>(highlightedSegmentId);
  const [transcript, setTranscript] = useState<{ id: number; speaker: string; startMs: number; text: string }[]>([]);
  const journalRef = useRef<Journal | undefined>(undefined);
  const revsRef = useRef<Map<string, number>>(new Map());
  const [transcriptEdit, setTranscriptEdit] = useState<{ id: number; speaker: boolean; value: string }>();
  const transcriptRef = useRef<HTMLUListElement | null>(null);

  const refreshBlocks = useCallback(async () => {
    // Providers can wait on the capture agent (secret store): they never hold the editor back while recording.
    void Promise.all([client.providers(), client.templates()])
      .then(([p, templates]) => { setProviders(p); setTemplates(templates); })
      .catch(() => undefined);
    try {
      const [b, t, a] = await Promise.all([
        client.blocks(meetingId),
        client.transcript(meetingId),
        client.actions(meetingId),
      ]);
      setBlocks(b);
      setActions(a);
      setTranscript(t.map((s) => ({ id: s.id, speaker: s.speaker, startMs: s.startMs, text: s.text })));
      for (const block of b) {
        revsRef.current.set(block.id, block.client_rev);
      }
    } finally {
      setLoading(false);
    }
  }, [client, meetingId]);

  useEffect(() => {
    let alive = true;
    const name = `interline-notes-${meetingId}`;
    openJournal(name).then((journal) => {
      if (!alive) return journal.close();
      journalRef.current = journal;
      void refreshBlocks().catch(setError);
    });
    return () => {
      alive = false;
      journalRef.current?.close();
      journalRef.current = undefined;
    };
  }, [meetingId, refreshBlocks]);

  useEffect(() => {
    if (!coreAlive || !journalRef.current) return;
    void replay(journalRef.current, async (entry) => {
      await client.putBlock(entry.meetingId, entry.blockId, apiPayload(entry.payload), entry.clientRev);
    }).then(() => refreshBlocks());
  }, [coreAlive, client, refreshBlocks]);

  const hasProvider = providers.some((p) => (p.has_key || p.kind === 'ollama'));
  const userBlocks = blocks.filter((b) => b.origin === 'user');
  const aiBlocks = blocks.filter((b) => b.origin === 'ai');
  const additions = aiBlocks.filter((b) => b.parent_id);
  const summary = aiBlocks.find((b) => b.ai_role === 'summary');
  const otherPoints = aiBlocks.filter((b) => !b.parent_id && b.ai_role !== 'summary');

  const sendBlock = async (blockId: string, payload: JournalPayload) => {
    const journal = journalRef.current;
    if (!journal) return false;
    const nextRev = (revsRef.current.get(blockId) ?? 0) + 1;
    revsRef.current.set(blockId, nextRev);
    const ok = await submitEdit(journal, async () => {
      await client.putBlock(meetingId, blockId, apiPayload(payload), nextRev);
    }, { meetingId, blockId, clientRev: nextRev, payload });
    if (ok) {
      await refreshBlocks();
    } else if (coreAlive) {
      setError({ code: 'notes_save_failed' });
    }
    return ok;
  };

  const enhance = async () => {
    if (!hasProvider) return;
    setEnhancing(true);
    setError(undefined);
    try {
      const result = await client.enhance(meetingId, templateId || undefined);
      if (result.status === 'invalid_output') {
        setError({ code: 'invalid_output' });
      }
      await refreshBlocks();
    } catch (e) {
      setError(e);
    } finally {
      setEnhancing(false);
    }
  };

  const acceptAddition = (blockId: string) => perform(async () => {
    await client.acceptBlock(meetingId, blockId);
    await refreshBlocks();
  });

  const deleteAddition = (blockId: string) => perform(async () => {
    await client.deleteBlock(meetingId, blockId);
    await refreshBlocks();
  });

  const perform = async (operation: () => Promise<void>) => {
    if (busy || enhancing) return;
    setBusy(true);
    setError(undefined);
    setCopied(false);
    try { await operation(); } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(true);
  };
  const changeAction = (id: string, status: 'open' | 'done' | 'dismissed') => perform(async () => {
    await client.updateAction(meetingId, id, status);
    await refreshBlocks();
    setBriefVersion((v) => v + 1);
  });

  const onSelectSource = (segmentId: number) => {
    setHighlightedSegment(segmentId);
    setTimeout(() => setHighlightedSegment((current) => (current === segmentId ? undefined : current)), 3000);
  };

  useEffect(() => {
    if (highlightedSegment == null || !transcriptRef.current) return;
    const item = transcriptRef.current.querySelector(`[data-segment-id="${highlightedSegment}"]`);
    item?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'center' });
  }, [highlightedSegment]);

  if (loading) {
    return <p className="paper-hint" aria-busy="true">{t('loading_notes')}</p>; // Not a live region: the app status chip is the one status while recording starts.
  }

  const started = meeting?.startedAt != null ? new Date(meeting.startedAt) : undefined;
  const minutes = meeting?.startedAt != null && meeting.endedAt != null ? Math.max(1, Math.round((meeting.endedAt - meeting.startedAt) / MINUTE_MS)) : undefined;
  const sourcesOf = (block: Block) => block.sources.map((id) => {
    const seg = transcript.find((s) => s.id === id);
    return { segmentId: id, label: seg ? `${seg.speaker} ${formatClock(seg.startMs)}` : `S${id}` };
  });
  const addition = (block: Block) => (
    <AiAddition
      key={block.id}
      blockId={block.id}
      text={block.plain_text}
      state={(block.ai_state as 'proposed' | 'accepted' | 'edited') ?? 'proposed'}
      sources={sourcesOf(block)}
      onSelectSource={onSelectSource}
      onAccept={() => acceptAddition(block.id)}
      onDelete={() => deleteAddition(block.id)}
      onEdit={() => { setEditing(block); setEditText(block.plain_text); }}
    />
  );

  // While capturing, the paper is a plain notebook (prototype screen 02): enhancement controls wait for the end.
  const live = meeting != null && ['starting', 'recording', 'paused'].includes(meeting.status);
  // Switch back to Mine to edit your own lines; the enhanced view reads them in place.
  const interleaved = mode === 'enhanced' && (additions.length > 0 || summary != null) && !live;
  return (
    <section className="notes-view">
      <Brief key={briefVersion} client={client} meetingId={meetingId} />
      <article className="paper">
        <header className="paper-head">
          <p className="mono paper-meta">
            {started && <time dateTime={started.toISOString()}>{started.toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' })}</time>}
            {started && <time dateTime={started.toISOString()}>{started.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}</time>}
            {minutes != null && <span>{new Intl.NumberFormat(language, { style: 'unit', unit: 'minute', unitDisplay: 'narrow' }).format(minutes)}</span>}
          </p>
          <h1 className="paper-title">{meeting?.title || t('untitled')}</h1>
          {!live && <button type="button" className="paper-transcript" onClick={() => transcriptRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })}><Icon name="transcript" />{t('transcript')}</button>}
          {live && <p className={`recording-stamp${meeting?.status === 'paused' ? ' paused' : ''}`}><span className="rec-dot" aria-hidden="true" />{stateLabel(meeting!.status, t)}</p>}
          {!live && <>
          <div className="notes-toolbar">
            <label>{t('note_template')}<select value={templateId} onChange={(e) => setTemplateId(e.target.value)} disabled={enhancing || busy}>
              <option value="">{t('default_template')}</option>
              {templates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
            </select></label>
            <EnhancedToggle mode={mode} onChange={setMode} />
            <button type="button" onClick={enhance} disabled={!hasProvider || enhancing || busy} aria-busy={enhancing}>
              {t('enhance')}
            </button>
          </div>
          <div className="notes-secondary">
            <button type="button" className="btn-quiet" disabled={busy || enhancing || (aiBlocks.length === 0 && actions.length === 0)} onClick={() => void perform(async () => { await client.undoEnhance(meetingId); await refreshBlocks(); setBriefVersion((v) => v + 1); })}>{t('undo_enhancement')}</button>
            <button type="button" className="btn-quiet" disabled={busy || enhancing || !aiBlocks.some((b) => b.ai_state === 'proposed')} onClick={() => void perform(async () => { for (const b of aiBlocks.filter((b) => b.ai_state === 'proposed')) await client.acceptBlock(meetingId, b.id); await refreshBlocks(); })}>{t('accept_all')}</button>
            <button type="button" className="btn-quiet" disabled={busy || enhancing || !hasProvider} onClick={() => void perform(async () => { const result = await client.followUpEmail(meetingId); if (result.status !== 'ok') throw { code: result.status === 'invalid_output' ? 'invalid_output' : undefined }; setDraft(result); })}>{t('followup_draft')}</button>
            <label><input type="checkbox" checked={withTranscript} onChange={(e) => setWithTranscript(e.target.checked)} />{t('include_transcript')}</label>
            <button type="button" className="btn-quiet" disabled={busy} onClick={() => void perform(async () => copy(await client.exportMarkdown(meetingId, withTranscript)))}>{t('copy_markdown')}</button>
            {copied && <span role="status">{t('copied')}</span>}
            {enhancing && <span className="enhancing">{t('enhancing')}</span>}
            {!hasProvider && <span className="paper-hint">{t('configure_provider')}</span>}
          </div>
          </>}
        </header>
        {Boolean(error) && <p role="alert">{errorMessage(error)}</p>}
        {!coreAlive && <Banner role="status">{t('engine_restarting')}</Banner>}
        <div className="paper-body">
          {!live && <>
          <div className="paper-label">
            <span>{t(mode === 'mine' ? 'original_note' : 'note_completed')}</span>
            {mode === 'enhanced' && <p className="legend" aria-hidden="true">
              <span className="legend-mine">{t('legend_mine')}</span>
              <span className="legend-ai">{t('legend_ai')}</span>
            </p>}
          </div>
          <p className="promise"><Icon name="lock" />{t('promise_line')}</p>
          </>}
          {interleaved ? (
            // Enhanced reading view: each addition hangs under the line it completes. User text is shown as stored, never rewritten.
            <div className="note-read">
              {summary && <section className="note-section" aria-label={t('summary')}>
                <h2 className="section-label">{t('summary')}</h2>
                {addition(summary)}
              </section>}
              <h2 className="section-label">{t('key_points')}</h2>
              {userBlocks.map((block) => (
                <Fragment key={block.id}>
                  <p className="note-line" data-origin="user" data-block-id={block.id}>{block.plain_text}</p>
                  {additions.filter((a) => a.parent_id === block.id).map(addition)}
                </Fragment>
              ))}
              {additions.filter((a) => !userBlocks.some((b) => b.id === a.parent_id)).map(addition)}
            </div>
          ) : <>
            <p className="section-label notes-label">{t('my_notes')}{live && <span>{t('write_as_you_think')}</span>}</p>
            <UserEditor anchorTime={anchorTime} recordingStartedAt={meeting?.status === 'recording' ? meeting.startedAt : null} blocks={userBlocks} onChange={sendBlock} />
          </>}
          {mode === 'enhanced' && (
            <>
              {!interleaved && additions.map(addition)}
              {otherPoints.length > 0 && (
                <div className="other-points">
                  <p className="section-label">{t('other_points')}</p>
                  {otherPoints.map(addition)}
                </div>
              )}
            </>
          )}
          {mode === 'enhanced' && actions.length > 0 && <section aria-label={t('actions')}>
            <h2 className="section-label">{t('actions')}</h2>
            <ul>{actions.map((action) => <li key={action.id}>
              <label><input type="checkbox" disabled={busy} checked={action.status === 'done'} onChange={(e) => void changeAction(action.id, e.target.checked ? 'done' : 'open')} />{action.text}</label>
              {action.owner && <span> {action.owner}</span>}{action.due_date && <time> {action.due_date}</time>}
              <span> {t(action.status === 'dismissed' ? 'action_dismissed' : action.status === 'done' ? 'action_done' : 'action_open')}</span>
              {action.status !== 'dismissed' && <button type="button" disabled={busy} aria-label={t('dismiss_action_named', { text: action.text })} onClick={() => void changeAction(action.id, 'dismissed')}>{t('dismiss')}</button>}
              {action.source_segment_id != null && <CitationChip segmentId={action.source_segment_id} label={`S${action.source_segment_id}`} onSelect={onSelectSource} />}
            </li>)}</ul>
          </section>}
          <p className="saved" data-pending={!coreAlive}><Icon name="check" />{t('saved_on_mac')}</p>
        </div>
      </article>
      {editing && <Dialog label={t('edit_addition')} onCancel={() => { if (!busy) setEditing(undefined); }} isolateKeys>
        <h2>{t('edit_addition')}</h2>
        <label>{t('ai_addition')}<textarea value={editText} onChange={(e) => setEditText(e.target.value)} /></label>
        {Boolean(error) && <p role="alert">{errorMessage(error)}</p>}
        <div className="dialog-actions">
          <button type="button" disabled={busy} onClick={() => setEditing(undefined)}>{t('cancel')}</button>
          <button type="button" disabled={busy} onClick={() => void perform(async () => { if (await sendBlock(editing.id, journalPayload(editing.kind, editing.position, editText, editText, editing.anchor_ms))) setEditing(undefined); })}>{t('save')}</button>
        </div>
      </Dialog>}
      {draft && <Dialog label={t('followup_draft')} onCancel={() => setDraft(undefined)} isolateKeys>
        <h2>{draft.subject}</h2><div>{draft.body?.split('\n').map((line, index) => <p key={index}>{line || <br />}</p>)}</div>
        {draft.sources.map((id) => <CitationChip key={id} segmentId={id} label={`S${id}`} onSelect={(id) => { setDraft(undefined); onSelectSource(id); }} />)}
        {Boolean(error) && <p role="alert">{errorMessage(error)}</p>}
        {copied && <p role="status">{t('copied')}</p>}
        <div className="dialog-actions"><button type="button" onClick={() => setDraft(undefined)}>{t('cancel')}</button><button type="button" disabled={busy} onClick={() => void perform(async () => copy(`${draft.subject}\n\n${draft.body}`))}>{t('copy')}</button></div>
      </Dialog>}
      {!live && <section className="transcript">
        <h2 className="section-label">{t('transcript')}</h2>
        <ul aria-label={t('transcript')} ref={transcriptRef}>
          {transcript.map((seg) => (
            <li
              key={seg.id}
              data-segment-id={seg.id}
              data-highlighted={highlightedSegment === seg.id}
            >
              <span className="mono">{formatClock(seg.startMs)}</span> <strong>{seg.speaker}</strong> {seg.text}
              <button type="button" aria-label={`${t('edit_segment')} - ${seg.speaker} ${formatClock(seg.startMs)} (${seg.id})`} onClick={() => setTranscriptEdit({ id: seg.id, speaker: false, value: seg.text })}>{t('edit_segment')}</button>
              <button type="button" aria-label={`${t('rename_speaker')} - ${seg.speaker} ${formatClock(seg.startMs)} (${seg.id})`} onClick={() => setTranscriptEdit({ id: seg.id, speaker: true, value: seg.speaker })}>{t('rename_speaker')}</button>
              {transcriptEdit?.id === seg.id && <form onSubmit={(event) => {
                event.preventDefault();
                const edit = transcriptEdit;
                void perform(async () => {
                  if (edit.speaker) await client.renameSpeaker(meetingId, edit.id, edit.value);
                  else await client.correctSegment(meetingId, edit.id, edit.value);
                  setTranscript(await client.transcript(meetingId));
                  setTranscriptEdit(undefined);
                });
              }}>
                <label>{t(transcriptEdit.speaker ? 'rename_speaker' : 'edit_segment')}<input autoFocus value={transcriptEdit.value} onChange={(e) => setTranscriptEdit({ ...transcriptEdit, value: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape') setTranscriptEdit(undefined); }} /></label>
                <button type="submit" disabled={busy || !transcriptEdit.value.trim()}>{t('save')}</button>
                <button type="button" onClick={() => setTranscriptEdit(undefined)}>{t('cancel')}</button>
              </form>}
            </li>
          ))}
        </ul>
      </section>}
    </section>
  );
}

function formatClock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

interface UserEditorProps {
  recordingStartedAt?: number | null;
  blocks: Block[];
  onChange: (blockId: string, payload: JournalPayload) => void;
  anchorTime?: () => number;
}

function positionFor(index: number): string {
  return `a${String(index).padStart(2, '0')}`;
}

function uuid(): string {
  // UUID v7: 48-bit timestamp (ms since epoch), version 7, random, variant bits.
  const now = Date.now();
  const timeHex = now.toString(16).padStart(12, '0');
  return `${timeHex.slice(0, 8)}-${timeHex.slice(8)}-7${hex(3)}-${hex(4, true)}-${hex(12)}`;
}

function hex(nibbles: number, variant: boolean = false): string {
  let out = '';
  for (let i = 0; i < nibbles; i++) {
    const nibble = variant && i === 0 ? (Math.random() * 4 | 0) | 0x8 : Math.random() * 16 | 0;
    out += nibble.toString(16);
  }
  return out;
}

const SAVE_DEBOUNCE_MS = 300;
const MINUTE_MS = 60_000;

function UserEditor({ blocks, onChange, recordingStartedAt, anchorTime }: UserEditorProps) {
  const { t } = useI18n();
  const editorRef = useRef<HTMLDivElement>(null);
  const anchorsRef = useRef(new Map<string, number>());
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const initialHtml = useMemo(() => {
    if (blocks.length === 0) return '<div data-block-id="' + uuid() + '" data-origin="user"><br></div>';
    return blocks.map((b) => `<div data-block-id="${b.id}" data-origin="user">${escapeHtml(b.plain_text)}</div>`).join('');
  }, []);

  const editorBlocks = () => {
    const children = Array.from(editorRef.current?.children ?? []).filter(
      (c): c is HTMLElement => c instanceof HTMLElement && c.tagName !== 'BR'
    );
    const seen = new Set<string>();
    return children.map((child, index) => {
      let id = child.dataset.blockId;
      if (!id || seen.has(id)) id = uuid();
      seen.add(id);
      child.dataset.blockId = id;
      const existing = blocks.find((b) => b.id === id);
      if (!anchorsRef.current.has(id)) {
        anchorsRef.current.set(id, existing?.anchor_ms ?? (anchorTime ? Math.floor(anchorTime()) : recordingStartedAt == null ? 0 : Math.max(0, Date.now() - recordingStartedAt)));
      }
      const text = child.innerText ?? '';
      return { id, payload: journalPayload('paragraph', existing?.position ?? positionFor(index), text, text, anchorsRef.current.get(id)) };
    });
  };

  const save = () => {
    for (const { id, payload } of editorBlocks()) onChange(id, payload);
  };

  const handleInput = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    editorBlocks();
    timerRef.current = setTimeout(save, SAVE_DEBOUNCE_MS);
  };

  const handleBlur = () => {
    if (timerRef.current) clearTimeout(timerRef.current);
    save();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      document.execCommand('insertParagraph', false);
    }
  };

  return (
    <div
      ref={editorRef}
      role="textbox"
      aria-label={t('notes')}
      aria-multiline="true"
      contentEditable
      className="notes-editor"
      onInput={handleInput}
      onBlur={handleBlur}
      onKeyDown={handleKeyDown}
      dangerouslySetInnerHTML={{ __html: initialHtml }}
    />
  );
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
