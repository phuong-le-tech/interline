// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { Notes } from './Notes';
import { setLanguage } from '../i18n/useI18n';
import type { CoreClient } from '../coreClient';
vi.mock('./journal', () => ({ openJournal: async () => ({ close() {} }), replay: async () => {} }));
afterEach(() => { cleanup(); setLanguage('en'); });
it.each(['en', 'fr'] as const)('edits and renames with unique row names in %s', async (language) => {
  setLanguage(language);
  const editLabel = language === 'fr' ? 'Modifier le segment' : 'Edit segment';
  const renameLabel = language === 'fr' ? 'Renommer la personne' : 'Rename speaker';
  const saveLabel = language === 'fr' ? 'Enregistrer' : 'Save';
  const client = {
    blocks: vi.fn().mockResolvedValue([]), providers: vi.fn().mockResolvedValue([]),
    templates: vi.fn().mockResolvedValue([]), actions: vi.fn().mockResolvedValue([]),
    brief: vi.fn().mockRejectedValue(new Error()),
    transcript: vi.fn().mockResolvedValue([{ id: 42, speaker: 'Me', startMs: 0, text: 'Original' }, { id: 43, speaker: 'Me', startMs: 10000, text: 'Next' }]),
    correctSegment: vi.fn().mockResolvedValue(undefined), renameSpeaker: vi.fn().mockResolvedValue(undefined),
  };
  render(<Notes client={client as unknown as CoreClient} meetingId="meeting1" coreAlive />);
  fireEvent.click(await screen.findByRole('button', { name: `${editLabel} - Me 00:00 (42)` }));
  expect(screen.getByRole('button', { name: `${editLabel} - Me 00:10 (43)` })).toBeDefined();
  expect(screen.getByRole('button', { name: `${renameLabel} - Me 00:10 (43)` })).toBeDefined();
  fireEvent.change(screen.getByRole('textbox', { name: editLabel }), { target: { value: 'Corrected' } });
  fireEvent.click(screen.getByRole('button', { name: saveLabel }));
  await waitFor(() => expect(client.correctSegment).toHaveBeenCalledWith('meeting1', 42, 'Corrected'));
  await waitFor(() => expect(screen.queryByRole('textbox', { name: editLabel })).toBeNull());
  fireEvent.click(screen.getByRole('button', { name: `${renameLabel} - Me 00:00 (42)` }));
  fireEvent.change(screen.getByRole('textbox', { name: renameLabel }), { target: { value: 'Alice' } });
  fireEvent.click(screen.getByRole('button', { name: saveLabel }));
  await waitFor(() => expect(client.renameSpeaker).toHaveBeenCalledWith('meeting1', 42, 'Alice'));
});
