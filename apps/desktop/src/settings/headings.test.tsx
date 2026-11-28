// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CoreClient, type SystemSettings } from '../coreClient';
import { Onboarding } from '../Onboarding';
import { Settings, type SettingsProps } from './Settings';
import { Models } from '../Models';
import { Shell } from '../shell/Shell';

afterEach(cleanup);
const system: SystemSettings = { version: '0.1.0', ram_bytes: 8 * 1024 ** 3, free_bytes: 1024 ** 3, audio_bytes: 0, model_bytes: 0,
  capabilities: { capture: { streams: ['mic', 'system'] }, calendar: false }, permissions: { microphone: 'granted', system_audio: 'granted' } };
function props(): SettingsProps {
  const client = new CoreClient({ port: 1, token: 'sk-test-ui' });
  vi.spyOn(client, 'systemSettings').mockResolvedValue(system);
  vi.spyOn(client, 'icsSource').mockResolvedValue({ configured: false });
  vi.spyOn(client, 'providers').mockResolvedValue([]);
  return { client, models: [], onDownload: vi.fn(), levels: { mic: 0, system: 0 }, active: false, onTestDisposed: vi.fn(), onError: vi.fn(), onChanged: vi.fn() };
}
const h1 = (container: HTMLElement) => within(container).queryAllByRole('heading', { level: 1 });

describe('one h1 per view', () => {
  it('the rail brand is not a page heading', () => {
    const { container } = render(<Shell view="live" destination="home" breadcrumb={['Home']} onNavigate={vi.fn()} onSearch={vi.fn()} actions={null}><div /></Shell>);
    expect(h1(container)).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'Interline', level: 2 })).toBeTruthy();
  });
  it('Settings has its own h1, and the open section is an h2', async () => {
    const { container } = render(<Settings {...props()} initialSection="storage" />);
    expect(h1(container)).toHaveLength(1);
    expect(await screen.findByRole('heading', { name: 'Storage', level: 2 })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Storage' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('button', { name: 'Audio' }));
    expect(h1(container)).toHaveLength(1);
  });
  it('Settings opens on General without an initial section', () => {
    render(<Settings {...props()} />);
    expect(screen.getByRole('button', { name: 'General' })).toHaveAttribute('aria-current', 'page');
  });
  it('Onboarding shows one h1 per step', () => {
    const { container } = render(<Onboarding {...props()} onComplete={vi.fn()} />);
    for (let step = 0; step < 3; step++) {
      expect(h1(container)).toHaveLength(1);
      fireEvent.click(screen.getByRole('button', { name: /^Continue/ }));
    }
    expect(h1(container)).toHaveLength(1);
  });
  it('the standalone Models view owns the h1; inside Settings it is an h2', () => {
    const page = render(<Models page models={[]} onDownload={vi.fn()} />);
    expect(h1(page.container)).toHaveLength(1);
    cleanup();
    const inner = render(<Models models={[]} onDownload={vi.fn()} />);
    expect(h1(inner.container)).toHaveLength(0);
  });
});
