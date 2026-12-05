// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Notes } from './Notes';
import type { CoreClient } from '../coreClient';
vi.mock('./journal', () => ({ openJournal: async () => ({ close() {} }), replay: async () => {} }));
afterEach(cleanup);
it('edits a stable segment and renames its speaker with labelled controls', async () => {
  const client = {
    blocks: vi.fn().mockResolvedValue([]), providers: vi.fn().mockResolvedValue([]),
    templates: vi.fn().mockResolvedValue([]), actions: vi.fn().mockResolvedValue([]),
    brief: vi.fn().mockRejectedValue(new Error()),
    transcript: vi.fn().mockResolvedValue([{ id: 42, speaker: 'Me', startMs: 0, text: 'Original' }]),
    correctSegment: vi.fn().mockResolvedValue(undefined), renameSpeaker: vi.fn().mockResolvedValue(undefined),
  };
  render(<Notes client={client as unknown as CoreClient} meetingId="meeting1" coreAlive />);
  fireEvent.click(await screen.findByRole('button', { name: 'Edit segment' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Edit segment' }), { target: { value: 'Corrected' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(client.correctSegment).toHaveBeenCalledWith('meeting1', 42, 'Corrected'));
  await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Edit segment' })).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: 'Rename speaker' }));
  fireEvent.change(screen.getByRole('textbox', { name: 'Rename speaker' }), { target: { value: 'Alice' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save' }));
  await waitFor(() => expect(client.renameSpeaker).toHaveBeenCalledWith('meeting1', 42, 'Alice'));
});
