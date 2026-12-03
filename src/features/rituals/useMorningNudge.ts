import { useEffect } from 'react';
import { notifyIfAway } from '@/app/useDesktop';
import { useNow } from '@/app/useNow';
import { useToday } from '@/app/useToday';
import { useTasksForDay } from '@/data/queries';
import { useProfile, useSettings } from '@/data/ReferenceData';
import { nowMinutes } from '@/domain/clock';
import { weekdayOf } from '@/domain/dates';
import { useRitualStatus } from './ritualStatus';

const SENT_KEY = 'pi-morning-nudge';
/** Not sent if the app only wakes up long after planning time. */
const WINDOW_MIN = 120;

function sentOn(): string | null {
  try {
    return localStorage.getItem(SENT_KEY);
  } catch {
    return null;
  }
}

/**
 * One notification at planning time on a workday, if the day is not
 * planned yet. Never more than once a day; nothing on days off.
 */
export function useMorningNudge(): void {
  const settings = useSettings();
  const profile = useProfile();
  const status = useRitualStatus();
  const today = useToday();
  const tasks = useTasksForDay(today);
  const nowMs = useNow(60_000);

  useEffect(() => {
    if (!(settings.morningNotification ?? true) || profile.onboardingCompletedAt === null || tasks === undefined) return;
    if (!settings.schedule[weekdayOf(today)]?.available || status.plan === 'done') return;
    const minute = nowMinutes();
    if (minute < settings.planningMin || minute > settings.planningMin + WINDOW_MIN || sentOn() === today) return;
    try {
      localStorage.setItem(SENT_KEY, today);
    } catch {
      /* may repeat after a reload without storage */
    }
    const carried = tasks.filter((t) => t.kind === 'task' && t.completedAt === null && t.rolloverDays > 0).length;
    const tomorrow = status.planDay !== today;
    const name = profile.name ? `, ${profile.name}` : '';
    notifyIfAway(
      `Good ${minute < 12 * 60 ? 'morning' : minute < 18 * 60 ? 'afternoon' : 'evening'}${name}`,
      `Ready to plan ${tomorrow ? 'tomorrow' : 'your day'}?${carried > 0 ? ` ${carried} unfinished ${carried === 1 ? 'task' : 'tasks'} carried over.` : ''}`,
    );
  }, [nowMs, settings, profile, status.plan, status.planDay, today, tasks]);
}
