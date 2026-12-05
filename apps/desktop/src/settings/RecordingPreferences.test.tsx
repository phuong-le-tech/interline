// @vitest-environment jsdom
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import type { CoreClient } from '../coreClient';
import { RecordingPreferences } from './RecordingPreferences';
it('loads the STT default and persists explicit automatic enhancement consent', async () => {
  const saveUiPreferences = vi.fn().mockResolvedValue({ stt_language: 'fr', auto_enhance: true });
  const client = { uiPreferences: vi.fn().mockResolvedValue({ stt_language: 'fr', auto_enhance: false }), saveUiPreferences } as unknown as CoreClient;
  render(<RecordingPreferences client={client} section="ai" />);
  const toggle = await screen.findByRole('checkbox');
  expect(toggle).not.toBeChecked();
  fireEvent.click(toggle);
  await waitFor(() => expect(saveUiPreferences).toHaveBeenCalledWith({ auto_enhance: true }));
});
