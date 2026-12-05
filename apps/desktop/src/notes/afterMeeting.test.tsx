// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Notes } from './Notes';
import { setLanguage } from '../i18n/useI18n';
import type { CoreClient } from '../coreClient';
vi.mock('./journal', () => ({ openJournal: async () => ({ close() {} }), replay: async () => {}, submitEdit: async (_j: unknown, send: () => Promise<void>) => { await send(); return true; } }));
afterEach(() => { cleanup(); setLanguage('en'); });
it('wires templates, undo, acceptance, actions and clipboard export', async () => {
  const client = {
    blocks: vi.fn().mockResolvedValue([{ id: 'ai1', kind: 'paragraph', origin: 'ai', position: 'a', content: 'Addition', plain_text: 'Addition', client_rev: 1, ai_state: 'proposed', sources: [1] }]),
    transcript: vi.fn().mockResolvedValue([]), providers: vi.fn().mockResolvedValue([{ has_key: true }]),
    brief: vi.fn().mockRejectedValue(new Error()), templates: vi.fn().mockResolvedValue([{ id: 'team', name: 'Team' }]),
    actions: vi.fn().mockResolvedValue([{ id: 'a1', text: 'Send report', status: 'open', source_segment_id: 1 }]),
    enhance: vi.fn().mockResolvedValue({ status: 'ok' }), undoEnhance: vi.fn().mockResolvedValue(undefined),
    acceptBlock: vi.fn().mockResolvedValue(undefined), updateAction: vi.fn().mockResolvedValue(undefined),
    exportMarkdown: vi.fn().mockResolvedValue('# Note'),
  };
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  render(<Notes client={client as unknown as CoreClient} meetingId="m1" coreAlive />);
  fireEvent.change(await screen.findByLabelText('Template'), { target: { value: 'team' } });
  fireEvent.click(screen.getByRole('button', { name: 'Enhance' }));
  await waitFor(() => expect(client.enhance).toHaveBeenCalledWith('m1', 'team'));
  fireEvent.click(screen.getByRole('button', { name: 'Undo enhancement' }));
  await waitFor(() => expect(client.undoEnhance).toHaveBeenCalledWith('m1'));
  fireEvent.click(screen.getByRole('button', { name: 'Accept all' }));
  await waitFor(() => expect(client.acceptBlock).toHaveBeenCalledWith('m1', 'ai1'));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Send report' }));
  await waitFor(() => expect(client.updateAction).toHaveBeenCalledWith('m1', 'a1', 'done'));
  fireEvent.click(screen.getByRole('checkbox', { name: 'Include transcript' }));
  fireEvent.click(screen.getByRole('button', { name: 'Copy Markdown' }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('# Note'));
  expect(client.exportMarkdown).toHaveBeenCalledWith('m1', true);
  fireEvent.click(screen.getByRole('radio', { name: 'Mine' }));
  expect(screen.queryByRole('checkbox', { name: 'Send report' })).toBeNull();
});

it.each([false, true])('anchors new user blocks and preserves the first anchor (session clock: %s)', async (sessionClock) => {
  const putBlock = vi.fn().mockResolvedValue({});
  const client = { blocks: async () => [], transcript: async () => [], providers: async () => [], actions: async () => [], templates: async () => [], brief: async () => { throw new Error(); }, putBlock };
  const now = Date.now();
  render(<Notes client={client as unknown as CoreClient} meetingId="m1" coreAlive anchorTime={sessionClock ? () => 12500 : undefined} meeting={{ id: 'm1', title: 'Meeting', status: 'recording', startedAt: now - 12000, endedAt: null, consentAckAt: null }} />);
  const editor = await screen.findByRole('textbox', { name: 'Notes' });
  Object.defineProperty(editor.firstElementChild, 'innerText', { configurable: true, value: 'My words' });
  fireEvent.input(editor);
  fireEvent.blur(editor);
  await waitFor(() => expect(putBlock).toHaveBeenCalled());
  const first = putBlock.mock.calls[0];
  expect(first[2].anchor_ms).toBeGreaterThanOrEqual(12000);
  expect(first[2].anchor_ms).toBeLessThan(14000);
  if (sessionClock) expect(first[2].anchor_ms).toBe(12500);
  fireEvent.input(editor);
  fireEvent.blur(editor);
  await waitFor(() => expect(putBlock.mock.calls.length).toBeGreaterThan(1));
  expect(putBlock.mock.calls.at(-1)?.[2].anchor_ms).toBe(first[2].anchor_ms);
});

it('edits only the addition and copies a cited follow-up draft on explicit request', async () => {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
  HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
  const addition = { id: 'ai1', kind: 'paragraph', origin: 'ai', position: 'a', content: 'Addition', plain_text: 'Addition', client_rev: 1, ai_state: 'proposed', sources: [1] };
  const client = {
    blocks: vi.fn().mockResolvedValue([addition]), transcript: async () => [], providers: async () => [{ has_key: true }],
    actions: async () => [], templates: async () => [], brief: async () => { throw new Error(); },
    putBlock: vi.fn().mockResolvedValue({}), followUpEmail: vi.fn().mockResolvedValue({ status: 'ok', subject: 'Report', body: 'Please review.', sources: [1] }),
  };
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  render(<Notes client={client as unknown as CoreClient} meetingId="m1" coreAlive />);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit: Addition' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'AI addition' }), { target: { value: 'Edited addition' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(client.putBlock).toHaveBeenCalledWith('m1', 'ai1', expect.objectContaining({ plain_text: 'Edited addition' }), 2));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(client.followUpEmail).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Follow-up email draft' }));
  await screen.findByRole('dialog', { name: 'Follow-up email draft' });
  expect(screen.getAllByRole('button', { name: /^Source:/ }).length).toBeGreaterThan(1);
  expect(writeText).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
  await waitFor(() => expect(writeText).toHaveBeenCalledWith('Report\n\nPlease review.'));
});

it.each([['en', 'Dismiss'], ['fr', 'Fermer']] as const)('names action dismissal with context in %s', async (locale, dismiss) => {
  setLanguage(locale);
  const client = { blocks: async () => [], transcript: async () => [], providers: async () => [], templates: async () => [],
    actions: async () => [{ id: 'a1', text: 'Send report', status: 'open' }, { id: 'a2', text: 'Review budget', status: 'open' }],
    brief: async () => { throw new Error(); } };
  render(<Notes client={client as unknown as CoreClient} meetingId="m1" coreAlive />);
  for (const text of ['Send report', 'Review budget']) expect(await screen.findByRole('button', { name: `${dismiss}${locale === 'fr' ? ' : ' : ': '}${text}` })).toBeVisible();
});

it('shows the cited summary above Key points, each addition under its line, and keeps the summary out of Other points', async () => {
  const client = {
    blocks: vi.fn().mockResolvedValue([
      { id: 'u1', kind: 'paragraph', origin: 'user', position: 'a', content: 'budget ok', plain_text: 'budget ok', client_rev: 1, sources: [] },
      { id: 'ai1', kind: 'paragraph', origin: 'ai', parent_id: 'u1', position: 'a.1', content: 'Approved on Monday.', plain_text: 'Approved on Monday.', client_rev: 1, ai_state: 'proposed', sources: [1] },
      { id: 's1', kind: 'paragraph', origin: 'ai', position: 'z0', content: 'The team approved the budget.', plain_text: 'The team approved the budget.', client_rev: 1, ai_state: 'proposed', ai_role: 'summary', sources: [1] },
    ]),
    transcript: vi.fn().mockResolvedValue([]), providers: vi.fn().mockResolvedValue([]), templates: vi.fn().mockResolvedValue([]),
    brief: vi.fn().mockRejectedValue(new Error()), actions: vi.fn().mockResolvedValue([]),
  };
  render(<Notes client={client as unknown as CoreClient} meetingId="m1" coreAlive />);
  const summary = await screen.findByRole('region', { name: 'Summary' });
  expect(summary).toHaveTextContent('The team approved the budget.');
  expect(screen.queryByText('Other points')).toBeNull();
  const line = screen.getByText('budget ok');
  expect(line.nextElementSibling).toHaveTextContent('Approved on Monday.');
  expect(screen.getByRole('heading', { name: 'Key points' })).toBeInTheDocument();
});
