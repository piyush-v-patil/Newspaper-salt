import { db } from '@/data/db';
import type { Day } from '@/domain/dates';
import { formatMinutes } from '@/domain/dates';
import { entryDay } from '@/domain/time';

export interface DayFacts {
  finished: number;
  trackedMin: number;
  counters: { title: string; count: number; target: number | null; unit: string }[];
}

/** "Finished 4 tasks · 3:20 tracked · Leetcode 3/3 problems". Empty when nothing happened. */
export function formatFacts(facts: DayFacts): string {
  const parts: string[] = [];
  if (facts.finished > 0) parts.push(`Finished ${facts.finished} ${facts.finished === 1 ? 'task' : 'tasks'}`);
  if (facts.trackedMin > 0) parts.push(`${formatMinutes(facts.trackedMin)} tracked`);
  for (const c of facts.counters) {
    if (c.count === 0) continue;
    parts.push(`${c.title} ${c.count}${c.target !== null ? `/${c.target}` : ''}${c.unit ? ` ${c.unit}` : ''}`);
  }
  return parts.join(' · ');
}

/** What the day held, from the app's own records. */
export async function readDayFacts(day: Day): Promise<DayFacts> {
  const active = await db.tasks.where('state').equals('active').toArray();
  const finished = active.filter((t) => t.kind === 'task' && t.completedDay === day).length;
  const start = new Date(`${day}T00:00:00`).getTime();
  const entries = await db.timeEntries.where('start').between(start, start + 24 * 3600_000).toArray();
  const trackedMin = Math.floor(entries.filter((e) => entryDay(e) === day).reduce((sum, e) => sum + ((e.end ?? Date.now()) - e.start), 0) / 60_000);
  const counters = active
    .filter((t) => t.counter && (t.day === day || t.completedDay === day))
    .map((t) => ({ title: t.title, count: t.counter!.count, target: t.counter!.target, unit: t.counter!.unit }));
  return { finished, trackedMin, counters };
}
