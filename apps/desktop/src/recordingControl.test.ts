import { describe, expect, it, vi } from 'vitest';
import { recordingControl } from './recordingControl';

describe('shell recording controls', () => {
  it('uses the consent-aware start flow for start and idle toggle', () => {
    const start = vi.fn(); const stop = vi.fn();
    recordingControl('start', 'idle', start, stop);
    recordingControl('toggle', 'idle', start, stop);
    expect(start).toHaveBeenCalledTimes(2);
    expect(stop).not.toHaveBeenCalled();
  });
  it('stops active capture and ignores transitions and duplicate starts', () => {
    const start = vi.fn(); const stop = vi.fn();
    for (const state of ['recording', 'degraded']) {
      recordingControl('toggle', state, start, stop);
      recordingControl('stop', state, start, stop);
      recordingControl('start', state, start, stop);
    }
    for (const state of ['starting', 'processing']) recordingControl('toggle', state, start, stop);
    expect(stop).toHaveBeenCalledTimes(4);
    expect(start).not.toHaveBeenCalled();
  });
});
