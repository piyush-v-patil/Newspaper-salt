import type { Page } from '@playwright/test';
import { expect, test, addTasks } from './fixtures';

const entry = (page: Page) => page.getByRole('region', { name: 'Today’s entry' }).getByRole('textbox', { name: 'Diary entry' });

test('dictating a diary entry, starting from the day’s facts, and finding it in the shutdown', async ({ page }) => {
  // Stand in for the browser's speech recognition: it hears a phrase, first unsettled, then settled.
  await page.addInitScript(() => {
    class FakeRecognition {
      onresult: ((e: unknown) => void) | null = null;
      onend: (() => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      start() {
        void Promise.resolve().then(() => {
          this.onresult?.({ resultIndex: 0, results: [{ isFinal: false, 0: { transcript: 'worked on the' } }] });
          void Promise.resolve().then(() => this.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: 'worked on the pricing page' } }] }));
        });
      }
      stop() {
        this.onend?.();
      }
    }
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = FakeRecognition;
  });
  await page.goto('/');
  await addTasks(page, 'Send invoice');
  await page.getByRole('checkbox', { name: 'Complete Send invoice' }).click();

  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Diary' }).click();
  await expect(page).toHaveURL(/\/diary$/);
  await page.getByRole('button', { name: 'Start with today’s facts' }).click();
  await expect(entry(page)).toHaveValue('Finished 1 task.\n\n');

  await page.getByRole('button', { name: 'Dictate' }).click();
  await expect(entry(page)).toHaveValue('Finished 1 task.\n\nWorked on the pricing page');
  await page.getByRole('button', { name: /Stop dictating/ }).click();
  await expect(page.getByRole('button', { name: 'Dictate' })).toBeVisible();

  // Saved: it survives a reload, and the shutdown shows the same entry.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(entry(page)).toHaveValue('Finished 1 task.\n\nWorked on the pricing page');
  await page.goto('/shutdown');
  await page.getByRole('button', { name: 'Next' }).click();
  await expect(page.getByRole('textbox', { name: 'Diary entry' })).toHaveValue('Finished 1 task.\n\nWorked on the pricing page');
});

test('earlier entries collect below today’s, can be searched and edited', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-16T21:00:00') });
  await page.goto('/diary');
  await entry(page).fill('Long day of interviews. Felt good about the second one.');
  await page.waitForTimeout(800);

  await page.clock.setSystemTime(new Date('2026-11-17T21:00:00'));
  await page.reload();
  await expect(entry(page)).toHaveValue('');
  const earlier = page.getByTestId('diary-entry');
  await expect(earlier).toHaveCount(1);
  await expect(earlier).toContainText('Monday, November 16');
  await expect(earlier).toContainText('Long day of interviews.');

  await page.getByLabel('Search past entries').fill('pricing');
  await expect(earlier).toHaveCount(0);
  await expect(page.getByText('No entries mention “pricing”.')).toBeVisible();
  await page.getByLabel('Search past entries').fill('interview');
  await expect(earlier).toHaveCount(1);

  await earlier.hover();
  await page.getByRole('button', { name: 'Edit the entry for Monday, November 16' }).click();
  await earlier.getByRole('textbox', { name: 'Diary entry' }).fill('Long day of interviews. The second one went really well.');
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByTestId('diary-entry')).toContainText('The second one went really well.');
});

test('where the browser cannot dictate, the mic says what to do instead', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as Record<string, unknown>;
    delete w.SpeechRecognition;
    delete w.webkitSpeechRecognition;
  });
  await page.goto('/diary');
  await page.getByRole('button', { name: 'Dictate' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'can’t dictate' })).toBeVisible();
  await expect(entry(page)).toBeFocused();
});
