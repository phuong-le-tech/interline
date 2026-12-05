import { afterEach, expect, it, vi } from 'vitest';
import { CoreClient } from '../coreClient';
afterEach(() => vi.unstubAllGlobals());
it.each([false, true])('exports Markdown with transcript=%s through the authenticated client', async (withTranscript) => {
  const fetch = vi.fn().mockResolvedValue(new Response('# Note'));
  vi.stubGlobal('fetch', fetch);
  const client = new CoreClient({ port: 4321, token: 'test-token' });
  expect(await client.exportMarkdown('meeting1', withTranscript)).toBe('# Note');
  expect(fetch).toHaveBeenCalledWith(`http://127.0.0.1:4321/api/v1/meetings/meeting1/export?format=markdown&transcript=${withTranscript}`, expect.objectContaining({ headers: { Authorization: 'Bearer test-token' } }));
});
