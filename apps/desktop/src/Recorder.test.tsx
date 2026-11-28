// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Recorder, formatElapsed } from './Recorder';

afterEach(cleanup);

describe('Recorder', () => {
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
    fireEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onStop).toHaveBeenCalledOnce();
  });
});
