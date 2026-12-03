import type { Page } from '@playwright/test';
import { expect, setSettings, test, addTasks } from './fixtures';

const card = (page: Page, title: string) => page.getByTestId('task').filter({ hasText: title });

test('coming back after days away: one welcome-back card, nothing else pops up', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-17T09:00:00') });
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await addTasks(page, 'Write cover letter', 'Leetcode', 'Call bank');

  // Three days later, in the evening, with every prompt switched on.
  await page.clock.setSystemTime(new Date('2026-11-20T20:30:00'));
  await setSettings(page, { autoPlanning: true, autoShutdown: true, weeklyPlan: { weekday: 1, min: 480, auto: true }, weeklyReview: { weekday: 5, min: 900, auto: true } });
  const welcome = page.getByRole('dialog', { name: 'Welcome back, Pi' });
  await expect(welcome).toContainText('Last here Tuesday, Nov 17, 3 days ago.');
  await expect(welcome).toContainText('3 unfinished tasks were carried over to today.');

  await welcome.getByRole('button', { name: 'Review them' }).click();
  await welcome.getByRole('button', { name: 'Move Call bank to backlog' }).click();
  await welcome.getByRole('button', { name: 'Keep Leetcode on today' }).click();
  await welcome.getByRole('button', { name: 'Done' }).click();
  await expect(welcome).toContainText('Nothing else needs you tonight');
  await welcome.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(card(page, 'Call bank')).toHaveCount(0);
  await expect(card(page, 'Leetcode')).toBeVisible();

  // Nothing else appears for the rest of the visit.
  await page.clock.fastForward('30:00');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Move all to backlog sends the carried-over tasks away in one undoable step', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-17T09:00:00') });
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await addTasks(page, 'Old one', 'Old two');
  await page.clock.setSystemTime(new Date('2026-11-19T10:00:00'));
  await page.reload();
  const welcome = page.getByRole('dialog', { name: /Welcome back/ });
  await welcome.getByRole('button', { name: 'Move all to backlog' }).click();
  await expect(welcome).toContainText('a few minutes to plan today');
  await welcome.getByRole('button', { name: 'Not now' }).click();
  await expect(page.getByTestId('task')).toHaveCount(0);
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByTestId('task')).toHaveCount(2);
});

test('at night, no prompts on a day without work; the shutdown still comes on a day you worked', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-11-17T20:00:00') });
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Main' })).toBeVisible();
  await setSettings(page, { autoPlanning: true, autoShutdown: true });
  await page.clock.fastForward('01:00');
  // Not "plan today" (the day is over), and no shutdown (nothing was done).
  await expect(page.getByRole('dialog')).toHaveCount(0);

  await addTasks(page, 'Quick fix');
  await page.getByRole('checkbox', { name: 'Complete Quick fix' }).click();
  await page.clock.fastForward('01:00');
  await expect(page.getByRole('dialog')).toContainText('Time to shut down');
});
