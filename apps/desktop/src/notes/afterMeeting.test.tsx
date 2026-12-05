// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Notes } from './Notes';
import type { CoreClient } from '../coreClient';
vi.mock('./journal', () => ({ openJournal: async () => ({ close() {} }), replay: async () => {}, submitEdit: async (_j: unknown, send: () => Promise<void>) => { await send(); return true; } }));
afterEach(cleanup);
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
});
