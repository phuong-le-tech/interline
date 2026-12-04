// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Segmented } from './Segmented';
import { Banner } from './Banner';
import { detectPlatform, modifierGlyph } from '../platform';

describe('Segmented', () => {
  it('is a radiogroup and reports the picked value', () => {
    const onChange = vi.fn();
    render(<Segmented label="Version" value="a" options={[{ value: 'a', label: 'Mine' }, { value: 'b', label: 'Enhanced' }]} onChange={onChange} />);
    expect(screen.getByRole('radiogroup', { name: 'Version' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Mine' })).toBeChecked();
    fireEvent.click(screen.getByRole('radio', { name: 'Enhanced' }));
    expect(onChange).toHaveBeenCalledWith('b');
  });
});

describe('Banner', () => {
  it('keeps its role and tone class', () => {
    render(<Banner tone="owed" role="status">Owed</Banner>);
    expect(screen.getByRole('status')).toHaveClass('banner', 'banner-owed');
  });
});

describe('platform', () => {
  it('maps user agents and picks the shortcut glyph', () => {
    expect(detectPlatform({ userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' })).toBe('macos');
    expect(detectPlatform({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' })).toBe('windows');
    expect(detectPlatform({ userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' })).toBe('linux');
    expect(modifierGlyph('windows')).toBe('Ctrl');
  });
});
