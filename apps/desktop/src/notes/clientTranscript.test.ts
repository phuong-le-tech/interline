import { afterEach, expect, it, vi } from 'vitest';
import { CoreClient } from '../coreClient';

afterEach(() => vi.unstubAllGlobals());
it('sends authenticated JSON corrections and speaker renames', async () => {
  const fetch = vi.fn().mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
  vi.stubGlobal('fetch', fetch);
  const client = new CoreClient({ port: 4321, token: 'test-token' });
  await client.correctSegment('meeting1', 42, 'Corrected');
  await client.renameSpeaker('meeting1', 42, 'Alice');
  expect(fetch).toHaveBeenNthCalledWith(1, 'http://127.0.0.1:4321/api/v1/meetings/meeting1/segments/42', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ text: 'Corrected' }), headers: { Authorization: 'Bearer test-token', 'Content-Type': 'application/json' } }));
  expect(fetch).toHaveBeenNthCalledWith(2, 'http://127.0.0.1:4321/api/v1/meetings/meeting1/segments/42/speaker', expect.objectContaining({ method: 'PATCH', body: JSON.stringify({ label: 'Alice' }) }));
});
