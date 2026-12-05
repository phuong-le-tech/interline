import { useI18n } from '../i18n/useI18n';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CoreClient, type Meeting, type Block, type BlockPayload as ApiBlockPayload, type Provider } from '../coreClient';
import { openJournal, replay, submitEdit, type BlockPayload as JournalPayload, type Journal } from './journal';
import { AiAddition } from './AiAddition';
import { EnhancedToggle } from './EnhancedToggle';
import { Brief } from './Brief';
import { Icon } from '../ui/Icon';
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
  const transcriptRef = useRef<HTMLUListElement | null>(null);

  const refreshBlocks = useCallback(async () => {
    try {
      const [b, t, p] = await Promise.all([
        client.blocks(meetingId),
        client.transcript(meetingId),
        client.providers(),
      ]);
      setBlocks(b);
      setTranscript(t.map((s) => ({ id: s.id, speaker: s.speaker, startMs: s.startMs, text: s.text })));
      setProviders(p);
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
      void refreshBlocks();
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
  const otherPoints = aiBlocks.filter((b) => !b.parent_id);

  const sendBlock = async (blockId: string, payload: JournalPayload) => {
    const journal = journalRef.current;
    if (!journal) return;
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
  };

  const enhance = async () => {
    if (!hasProvider) return;
    setEnhancing(true);
    setError(undefined);
    try {
      const result = await client.enhance(meetingId);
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

  const acceptAddition = async (blockId: string) => {
    try {
      await client.acceptBlock(meetingId, blockId);
      await refreshBlocks();
    } catch (e) {
      setError(e);
    }
  };

  const deleteAddition = async (blockId: string) => {
    try {
      await client.deleteBlock(meetingId, blockId);
      await refreshBlocks();
    } catch (e) {
      setError(e);
    }
  };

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
    return <p role="status">{t('loading_notes')}</p>;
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
    />
  );

  return (
    <section className="notes-view">
      <Brief client={client} meetingId={meetingId} />
      <article className="paper">
        <header className="paper-head">
          <p className="mono paper-meta">
            {started && <time dateTime={started.toISOString()}>{started.toLocaleDateString(language, { weekday: 'long', day: 'numeric', month: 'long' })}</time>}
            {started && <time dateTime={started.toISOString()}>{started.toLocaleTimeString(language, { hour: '2-digit', minute: '2-digit' })}</time>}
            {minutes != null && <span>{new Intl.NumberFormat(language, { style: 'unit', unit: 'minute', unitDisplay: 'narrow' }).format(minutes)}</span>}
          </p>
          <h1 className="paper-title">{meeting?.title || t('untitled')}</h1>
          <div className="notes-toolbar">
            <EnhancedToggle mode={mode} onChange={setMode} />
            <button type="button" onClick={enhance} disabled={!hasProvider || enhancing} aria-busy={enhancing}>
              {t('enhance')}
            </button>
            {enhancing && <span className="enhancing">{t('enhancing')}</span>}
            {!hasProvider && <span className="paper-hint">{t('configure_provider')}</span>}
          </div>
        </header>
        {Boolean(error) && <p role="alert">{errorMessage(error)}</p>}
        {!coreAlive && <Banner role="status">{t('engine_restarting')}</Banner>}
        <div className="paper-body">
          <p className="promise">{t('promise_line')}</p>
          <p className="legend" aria-hidden="true">
            <span className="legend-mine">{t('legend_mine')}</span>
            <span className="legend-ai">{t('legend_ai')}</span>
          </p>
          <p className="section-label">{t('my_notes')}</p>
          <UserEditor blocks={userBlocks} onChange={sendBlock} anchorTime={anchorTime} />
          {mode === 'enhanced' && (
            <>
              {additions.map(addition)}
              {otherPoints.length > 0 && (
                <div className="other-points">
                  <p className="section-label">{t('other_points')}</p>
                  {otherPoints.map(addition)}
                </div>
              )}
            </>
          )}
          <p className="saved" data-pending={!coreAlive}><Icon name="check" />{t('saved_on_mac')}</p>
        </div>
      </article>
      <section className="transcript">
        <h2 className="section-label">{t('transcript')}</h2>
        <ul aria-label={t('transcript')} ref={transcriptRef}>
          {transcript.map((seg) => (
            <li
              key={seg.id}
              data-segment-id={seg.id}
              data-highlighted={highlightedSegment === seg.id}
            >
              <span className="mono">{formatClock(seg.startMs)}</span> <strong>{seg.speaker}</strong> {seg.text}
            </li>
          ))}
        </ul>
      </section>
    </section>
  );
}

function formatClock(ms: number): string {
  const seconds = Math.floor(ms / 1000);
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

interface UserEditorProps {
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

function UserEditor({ blocks, onChange, anchorTime }: UserEditorProps) {
  const { t } = useI18n();
  const editorRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const anchors = useRef(new Map<string, number>());

  const initialHtml = useMemo(() => {
    if (blocks.length === 0) return '<div data-block-id="' + uuid() + '" data-origin="user"><br></div>';
    return blocks.map((b) => `<div data-block-id="${b.id}" data-origin="user">${escapeHtml(b.plain_text)}</div>`).join('');
  }, []);

  const save = () => {
    const editor = editorRef.current;
    if (!editor) return;
    const children = Array.from(editor.children).filter(
      (c): c is HTMLElement => c instanceof HTMLElement && c.tagName !== 'BR'
    );
    const seen = new Set<string>();
    children.forEach((child, index) => {
      const existing = blocks.find((block) => block.id === child.dataset.blockId);
      let id = child.dataset.blockId ?? existing?.id;
      if (!id || seen.has(id)) id = uuid();
      child.dataset.blockId = id;
      seen.add(id);
      const text = child.innerText ?? '';
      onChange(id, journalPayload('paragraph', existing?.position ?? positionFor(index), text, text,
        existing?.anchor_ms ?? anchors.current.get(id) ?? 0));
    });
  };

  const handleInput = () => {
    if (anchorTime) {
      const seen = new Set<string>();
      for (const child of Array.from(editorRef.current?.children ?? [])) {
        if (!(child instanceof HTMLElement)) continue;
        let id = child.dataset.blockId ?? uuid();
        if (seen.has(id)) id = uuid();
        seen.add(id);
        child.dataset.blockId = id;
        if ((child.innerText ?? child.textContent)?.trim() && !anchors.current.has(id)) anchors.current.set(id, Math.floor(anchorTime()));
      }
    }
    if (timerRef.current) clearTimeout(timerRef.current);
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
