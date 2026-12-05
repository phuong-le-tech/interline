/** Shell requests share the same consent-aware start callback as the Record button. */
export function recordingControl(action: string, state: string, start: () => void, stop: () => void,
  pause: () => void = () => {}, resume: () => void = () => {}) {
  if ((action === 'pause' || action === 'toggle-pause') && state === 'recording') { pause(); return; }
  if ((action === 'resume' || action === 'toggle-pause') && state === 'paused') { resume(); return; }
  const capturing = state === 'recording' || state === 'degraded' || state === 'paused';
  if ((action === 'stop' || action === 'toggle') && capturing) stop();
  else if ((action === 'start' || action === 'toggle') && !capturing && state !== 'starting' && state !== 'processing') start();
}
