import { describe, expect, it, vi } from 'vitest';
import { recordingControl } from './recordingControl';

describe('shell recording controls', () => {
  it('pauses and resumes only in the matching states and still stops a paused meeting', () => {
    const start = vi.fn(); const stop = vi.fn(); const pause = vi.fn(); const resume = vi.fn();
    for (const action of ['pause', 'toggle-pause']) recordingControl(action, 'recording', start, stop, pause, resume);
    for (const action of ['resume', 'toggle-pause']) recordingControl(action, 'paused', start, stop, pause, resume);
    recordingControl('pause', 'paused', start, stop, pause, resume);
    recordingControl('resume', 'recording', start, stop, pause, resume);
    recordingControl('stop', 'paused', start, stop, pause, resume);
    expect(pause).toHaveBeenCalledTimes(2);
    expect(resume).toHaveBeenCalledTimes(2);
    expect(stop).toHaveBeenCalledOnce();
    expect(start).not.toHaveBeenCalled();
  });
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
