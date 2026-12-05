import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { Page } from '@playwright/test';
import { expect, test, type NotesStack } from './support/notes-stack';

/**
 * Design fidelity capture (docs/UI-AUDIT.md). Runs only with DESIGN_CAPTURE=1 and writes PNGs to DESIGN_CAPTURE_DIR.
 * Never asserts on the design: a screen that cannot be reached is logged and skipped so one run captures everything.
 */
const capture = process.env.DESIGN_CAPTURE === '1';
const dir = process.env.DESIGN_CAPTURE_DIR ?? 'design-capture';
const wide = { width: 1280, height: 800 };
const narrow = { width: 900, height: 700 };
const misses: string[] = [];
// The core refuses http by default; this QA switch lets the loopback .ics below be fetched.
if (capture) process.env.INTERLINE_CALENDAR_ALLOWLOOPBACKHTTP = 'true';

async function shot(page: Page, name: string, options: { narrowToo?: boolean } = {}) {
  await page.setViewportSize(wide);
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(dir, `${name}.png`) });
  if (options.narrowToo) {
    await page.setViewportSize(narrow);
    await page.waitForTimeout(350);
    await page.screenshot({ path: join(dir, `${name}-900.png`) });
    await page.setViewportSize(wide);
  }
}

let current: Page;
async function step(name: string, body: () => Promise<void>) {
  try { await body(); } catch (error) {
    await current.screenshot({ path: join(dir, `miss-${name}.png`) }).catch(() => undefined);
    const why = String(error).split('\n').slice(0, 3).join(' | ').slice(0, 300);
    misses.push(`${name}: ${why}`);
    console.log(`MISS ${name} :: ${why}`);
  }
}

async function ready(stack: NotesStack) {
  expect(stack.viteReady, stack.diagnostics()).toBe(true);
  expect(stack.coreReady, stack.diagnostics()).toBe(true);
}

/** A loopback .ics with two events today, so Today has meetings. */
async function icsServer() {
  const day = new Date();
  const stamp = (h: number) => { const d = new Date(day); d.setHours(h, 0, 0, 0); return d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, ''); };
  const event = (uid: string, h: number, title: string) => `BEGIN:VEVENT\r\nUID:${uid}\r\nDTSTART:${stamp(h)}\r\nDTEND:${stamp(h + 1)}\r\nSUMMARY:${title}\r\nEND:VEVENT\r\n`;
  const body = `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//capture//EN\r\n${event('a', 14, 'Design and engineering handoff')}${event('b', 16, 'Customer feedback review')}END:VCALENDAR\r\n`;
  const server = createServer((_, res) => { res.setHeader('Content-Type', 'text/calendar'); res.end(body); });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/cal.ics`, stop: () => new Promise<void>((done) => server.close(() => done())) };
}

const click = (page: Page, name: string | RegExp, exact = true) => page.getByRole('button', { name, exact }).first().click();

test.describe('design capture', () => {
  test.skip(!capture, 'set DESIGN_CAPTURE=1 to run');
  test.setTimeout(300_000);

  test('every screen of the shipped UI', async ({ page, stacks }) => {
    await mkdir(dir, { recursive: true });
    current = page;
    page.setDefaultTimeout(8_000);
    await page.setViewportSize(wide);
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });

    // ---- Stack A: existing user, seeded meeting, provider, human notes
    const a = await stacks();
    await ready(a);
    a.seed();
    await a.configureProvider();
    await a.putNotes();
    // The capture shows the enhance/v2 summary too; the golden reply predates it, so one cited sentence is added here.
    const reply = JSON.parse(a.reply) as Record<string, unknown> & { other_points?: { sources: number[] }[] };
    const cite = reply.other_points?.[0]?.sources ?? [];
    a.model!.reply = JSON.stringify({ ...reply, summary: { text: 'Le budget T3 est valide, la sortie est decalee au 15 decembre.', sources: cite } });
    await a.api('POST', '/meetings', { title: a.meeting.title }); // a related meeting, so the brief has something to show
    const ics = await icsServer();
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Interline' })).toBeVisible();
    // X1: the three bundled families really load (a declared face that fails to load would still "check" true when unused).
    const fonts = await page.evaluate(async () => {
      const specs = ['14px "Inter Variable"', '17px "Source Serif 4 Variable"', '500 11px "JetBrains Mono"'];
      await Promise.all(specs.map((spec) => document.fonts.load(spec)));
      return { check: specs.map((spec) => document.fonts.check(spec)), loaded: [...document.fonts].filter((face) => face.status === 'loaded').map((face) => face.family.replaceAll('"', '')).sort() };
    });
    expect(fonts.check).toEqual([true, true, true]);
    expect(fonts.loaded).toEqual(['Inter Variable', 'JetBrains Mono', 'Source Serif 4 Variable']);

    await step('home-empty-calendar', () => shot(page, '01-home-no-calendar', { narrowToo: true }));
    await step('home-today', async () => {
      await page.getByText('Calendar', { exact: true }).first().click();
      await page.getByRole('textbox', { name: 'Calendar address' }).fill(ics.url);
      await click(page, /Connect calendar/i, false);
      await expect(page.getByRole('list', { name: /today/i }).getByRole('listitem').first()).toBeVisible();
      await shot(page, '02-home-today-meetings');
    });
    await step('palette', async () => {
      await page.keyboard.press('ControlOrMeta+K');
      await page.getByRole('dialog', { name: 'Search' }).getByRole('combobox').fill('reunion');
      await expect(page.getByRole('dialog', { name: 'Search' }).getByRole('option').first()).toBeVisible();
      await shot(page, '03-palette-results');
      await page.keyboard.press('Escape');
    });
    await step('shortcuts', async () => {
      await page.keyboard.press('ControlOrMeta+/');
      await shot(page, '04-shortcuts-dialog');
      await page.keyboard.press('Escape');
    });
    await step('delete-confirm', async () => {
      await page.getByRole('button', { name: /^Delete / }).first().click();
      await shot(page, '05-delete-confirmation');
      await page.keyboard.press('Escape');
    });
    await step('note-human', async () => {
      await page.getByRole('list', { name: 'Meetings' }).getByRole('listitem').filter({ hasText: a.meeting.title })
        .last().getByRole('button', { name: 'Open notes' }).click();
      await expect(page.getByRole('textbox', { name: 'Notes' })).toBeVisible();
      await shot(page, '06-note-human-only', { narrowToo: true });
    });
    await step('brief-collapsed-open', async () => {
      await shot(page, '07-brief-collapsed');
      await page.getByText(/^Brief:/).click();
      await shot(page, '08-brief-open');
      await page.getByText(/^Brief:/).click();
    });
    await step('enhanced', async () => {
      await click(page, 'Enhance');
      await expect(page.locator('[data-origin="ai"]')).toHaveCount(5); // 4 golden blocks + the summary added above
      await shot(page, '09-note-enhanced-proposed', { narrowToo: true });
    });
    await step('accepted', async () => {
      const first = page.locator('[data-origin="ai"]').first();
      await first.focus();
      await page.keyboard.press('ControlOrMeta+Enter');
      await shot(page, '10-note-accepted-and-proposed');
    });
    await step('toggle-mine', async () => {
      await page.getByRole('radio', { name: 'Mine' }).check();
      await shot(page, '11-note-toggle-mine');
      await page.getByRole('radio', { name: 'Enhanced' }).check();
    });
    await step('citation-highlight', async () => {
      await page.locator('[data-origin="ai"]').first().getByRole('button', { name: /^Source/ }).first().click();
      await shot(page, '12-note-citation-transcript');
    });
    await step('core-down', async () => {
      await a.killCore();
      await page.waitForTimeout(3_000);
      await page.evaluate(() => document.querySelector('.scroll-area')?.scrollTo(0, 0));
      await shot(page, '13-error-core-unreachable');
      await a.restartCore();
    });

    // Settings sections (core is back; reload to get a fresh client)
    await page.goto('/');
    for (const [i, name] of ['General', 'Audio', 'Transcription', 'AI', 'Calendar', 'Privacy', 'Storage', 'About'].entries()) {
      await step(`settings-${name}`, async () => {
        if (i === 0) await click(page, 'Settings');
        await click(page, name);
        await page.waitForTimeout(500);
        await shot(page, `2${i}-settings-${name.toLowerCase()}`, { narrowToo: i === 0 });
      });
    }
    await step('audio-test-consent', async () => {
      await click(page, 'Audio');
      await click(page, 'Test both inputs');
      await shot(page, '29-consent-dialog-audio-test');
      await page.keyboard.press('Escape');
    });
    await step('trash', async () => {
      await click(page, 'Home');
      await page.getByRole('button', { name: /^Delete / }).first().click();
      await page.getByRole('dialog').getByRole('button', { name: 'Move to trash' }).click();
      await click(page, 'Settings');
      await click(page, 'Storage');
      await expect(page.getByRole('list', { name: 'Trashed meetings' })).toBeVisible();
      await shot(page, '30-trash-in-storage');
      await page.getByRole('button', { name: /^Permanently delete / }).first().click();
      await shot(page, '31-delete-permanent-confirmation');
      await page.keyboard.press('Escape');
    });
    await ics.stop();

    // ---- Stack B: first run, consent dialog, recording
    await a.stop();
    // A truly empty home: an existing user with nothing seeded.
    const empty = await stacks();
    await ready(empty);
    await page.goto('/');
    await step('empty-home', async () => {
      await expect(page.getByText(/No meetings yet/)).toBeVisible();
      await shot(page, '32-empty-no-meetings', { narrowToo: true });
    });
    await empty.stop();
    const b = await stacks({ model: false });
    await ready(b);
    await page.goto('/');
    await step('consent-record', async () => {
      await click(page, 'Record');
      await expect(page.getByRole('dialog')).toBeVisible();
      await shot(page, '33-consent-dialog-record');
      await page.getByRole('dialog').getByRole('button', { name: 'Continue' }).click();
    });
    await step('recording', async () => {
      await expect(page.getByRole('status').first()).toHaveText('recording');
      await page.waitForTimeout(2_000);
      await shot(page, '34-recording-bar', { narrowToo: true });
      await page.getByRole('button', { name: 'Show transcript' }).click();
      await expect(page.getByRole('list', { name: 'Transcript' }).getByRole('listitem').first()).toBeVisible({ timeout: 20_000 });
      await shot(page, '34-recording-live-transcript');
    });
    await step('capture-restarting', async () => {
      await page.waitForTimeout(500);
      await shot(page, '35-recording-later');
    });
    await b.stop();

    // ---- Stack C: onboarding steps 1 to 4
    const c = await stacks({ model: false, onboarding: true });
    await ready(c);
    await page.goto('/');
    for (let i = 0; i < 4; i++) {
      await step(`onboarding-${i + 1}`, async () => {
        await expect(page.getByRole('region', { name: 'Welcome to Interline' })).toBeVisible();
        await page.waitForTimeout(300);
        await shot(page, `4${i}-onboarding-${i + 1}`, { narrowToo: i === 0 });
        if (i < 3) await page.getByRole('button', { name: /^Continue/ }).first().click();
      });
    }
    await c.stop();

    // ---- Stack D: system audio denied -> permission banner
    const d = await stacks({ model: false, onboarding: true, denySystemAudio: true });
    await ready(d);
    await page.goto('/');
    await step('permission-banner', async () => {
      await page.getByRole('button', { name: /^Continue/ }).first().click();
      await expect(page.getByRole('alert').first()).toBeVisible();
      await shot(page, '50-error-permission-denied');
    });

    console.log(`CAPTURE_MISSES ${JSON.stringify(misses)}`);
  });
});
