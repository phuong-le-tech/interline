// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Recorder, formatElapsed } from './Recorder';

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Recorder', () => {
  it('freezes elapsed time during a pause and continues from the core snapshot on resume', () => {
    vi.useFakeTimers();
    vi.setSystemTime(10000);
    const props = { levels: { mic: 0, system: 0 }, canStop: true, onStop: vi.fn() };
    const view = render(<Recorder {...props} elapsedMs={5000} atWallMs={10000} />);
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByLabelText('Recording time')).toHaveTextContent('00:07');
    view.rerender(<Recorder {...props} paused elapsedMs={7000} atWallMs={12000} />);
    act(() => vi.advanceTimersByTime(30000));
    expect(screen.getByLabelText('Recording time')).toHaveTextContent('00:07');
    view.rerender(<Recorder {...props} elapsedMs={7000} atWallMs={42000} />);
    act(() => vi.advanceTimersByTime(2000));
    expect(screen.getByLabelText('Recording time')).toHaveTextContent('00:09');
  });
  it('offers pause while live and resume while paused', () => {
    const onPause = vi.fn();
    const onResume = vi.fn();
    const props = { levels: { mic: 0, system: 0 }, canStop: true, onStop: vi.fn(), onPause, onResume };
    const view = render(<Recorder {...props} paused={false} />);
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(onPause).toHaveBeenCalledOnce();
    view.rerender(<Recorder {...props} paused />);
    fireEvent.click(screen.getByRole('button', { name: 'Resume' }));
    expect(onResume).toHaveBeenCalledOnce();
    expect(view.container.querySelector('.recorder.paused')).not.toBeNull();
  });
  it('formats the elapsed time', () => {
    expect(formatElapsed(0)).toBe('00:00');
    expect(formatElapsed(75)).toBe('01:15');
    expect(formatElapsed(3725)).toBe('1:02:05');
  });
  it('lights ticks from the level and stops on click', () => {
    const onStop = vi.fn();
    render(<Recorder levels={{ mic: 1, system: 0 }} canStop onStop={onStop} />);
    const me = screen.getByRole('meter', { name: 'Me' });
    expect(me.querySelectorAll('[data-lit="true"]')).toHaveLength(8);
    expect(screen.getByRole('meter', { name: 'Them' }).querySelectorAll('[data-lit="true"]')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Finish' }));
    expect(onStop).toHaveBeenCalledOnce();
  });
});
