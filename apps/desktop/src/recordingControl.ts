/** Shell requests share the same consent-aware start callback as the Record button. */
export function recordingControl(action: string, state: string, start: () => void, stop: () => void) {
  const capturing = state === 'recording' || state === 'degraded';
  if ((action === 'stop' || action === 'toggle') && capturing) stop();
  else if ((action === 'start' || action === 'toggle') && !capturing && state !== 'starting' && state !== 'processing') start();
}
