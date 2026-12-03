import * as Dialog from '@radix-ui/react-dialog';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { format } from 'date-fns';
import { useState } from 'react';
import { useToday } from '@/app/useToday';
import { workingWindow } from '@/data/commands/sessions';
import { moveTasksToBacklog } from '@/data/commands/tasks';
import { useTasksForDay, useTasksInState } from '@/data/queries';
import { useProfile, useSettings } from '@/data/ReferenceData';
import { nowMinutes } from '@/domain/clock';
import { daysBetween, fromDay, shiftDay } from '@/domain/dates';
import { useRitualStatus } from './ritualStatus';
import { useVisit } from './visit';

const primary = 'h-9 rounded-md bg-ink px-4 text-[13.5px] font-medium text-canvas hover:opacity-90';
const quiet = 'h-9 rounded-md px-3 text-[13.5px] text-ink-2 hover:bg-hover';

/**
 * After a day or more away: one calm card instead of a run of prompts. It
 * says how long it has been and what piled up, offers one decision about
 * the carried-over tasks, then at most one suggestion.
 */
export function WelcomeBack() {
  const navigate = useNavigate();
  const { awaySince, welcomeOpen } = useVisit();
  const profile = useProfile();
  const settings = useSettings();
  const today = useToday();
  const status = useRitualStatus();
  const tasks = useTasksForDay(today);
  const archived = useTasksInState('archived');
  const immersive = useRouterState({ select: (s) => /^\/(focus|plan|shutdown|weekly|welcome|setup)/.test(s.location.pathname) });
  const [step, setStep] = useState<'tasks' | 'review' | 'next'>('tasks');
  const [kept, setKept] = useState<Set<string>>(new Set());

  if (!welcomeOpen || !awaySince || profile.onboardingCompletedAt === null || immersive || tasks === undefined) return null;

  const carried = tasks.filter((t) => t.kind === 'task' && t.completedAt === null && t.rolloverDays > 0);
  const since = fromDay(shiftDay(awaySince, 1)).getTime();
  const archivedSince = archived.filter((t) => (t.stateChangedAt ?? 0) >= since).length;
  const days = daysBetween(awaySince, today);
  const close = () => useVisit.setState({ welcomeOpen: false });
  const dayOver = nowMinutes() >= (workingWindow(settings, today).endMin || 17 * 60);
  const suggestPlan = !dayOver && status.plan !== 'done' && status.planDay === today;
  const current = step === 'tasks' && carried.length === 0 ? 'next' : step;

  const name = profile.name ? `, ${profile.name}` : '';
  return (
    <Dialog.Root open onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/20 data-[state=open]:animate-fade" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-[18%] z-50 flex max-h-[70vh] w-[min(460px,calc(100vw-32px))] -translate-x-1/2 flex-col gap-4 overflow-hidden rounded-xl border border-line bg-surface p-6 shadow-pop outline-none data-[state=open]:animate-pop"
        >
          <div className="flex flex-col gap-1">
            <Dialog.Title className="text-[19px] font-semibold tracking-tight">Welcome back{name}</Dialog.Title>
            <p className="text-[13.5px] text-ink-2">
              Last here {format(fromDay(awaySince), 'EEEE, MMM d')}, {days} days ago.
              {archivedSince > 0 && ` ${archivedSince} long-untouched ${archivedSince === 1 ? 'task went' : 'tasks went'} to the archive.`}
            </p>
          </div>

          {current === 'tasks' && (
            <>
              <p className="text-[14px]">
                <span className="font-medium">
                  {carried.length} unfinished {carried.length === 1 ? 'task was' : 'tasks were'} carried over to today.
                </span>{' '}
                What should happen to {carried.length === 1 ? 'it' : 'them'}?
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} onClick={() => setStep('review')}>
                  Review them
                </button>
                <button
                  type="button"
                  className={quiet}
                  onClick={() => {
                    void moveTasksToBacklog(carried.map((t) => t.id));
                    setStep('next');
                  }}
                >
                  Move all to backlog
                </button>
                <button type="button" className={quiet} onClick={() => setStep('next')}>
                  Keep on today
                </button>
              </div>
            </>
          )}

          {current === 'review' && (
            <>
              <ul aria-label="Carried-over tasks" className="-mx-2 flex min-h-0 flex-col overflow-y-auto">
                {carried
                  .filter((t) => !kept.has(t.id))
                  .map((t) => (
                    <li key={t.id} className="flex items-center gap-2 rounded-md px-2 py-1.5 text-[13.5px] hover:bg-hover">
                      <span className="min-w-0 flex-1 truncate">{t.title}</span>
                      <span className="shrink-0 text-[12px] text-ink-3">{t.rolloverDays === 1 ? '1 day' : `${t.rolloverDays} days`}</span>
                      <button type="button" aria-label={`Keep ${t.title} on today`} onClick={() => setKept(new Set([...kept, t.id]))} className="rounded px-2 py-0.5 text-[12.5px] text-ink-2 hover:bg-surface hover:text-ink">
                        Keep
                      </button>
                      <button type="button" aria-label={`Move ${t.title} to backlog`} onClick={() => void moveTasksToBacklog([t.id])} className="rounded px-2 py-0.5 text-[12.5px] text-accent hover:bg-accent-soft">
                        Backlog
                      </button>
                    </li>
                  ))}
                {carried.every((t) => kept.has(t.id)) && <li className="px-2 py-1.5 text-[13px] text-ink-3">All sorted.</li>}
              </ul>
              <div className="flex justify-end">
                <button type="button" className={primary} onClick={() => setStep('next')}>
                  Done
                </button>
              </div>
            </>
          )}

          {current === 'next' && (
            <>
              <p className="text-[14px] text-ink-2">
                {suggestPlan ? 'One thing that would help: a few minutes to plan today.' : dayOver ? 'Nothing else needs you tonight. Planning can wait for the morning.' : 'You’re all set.'}
              </p>
              <div className="flex gap-2">
                {suggestPlan && (
                  <button
                    type="button"
                    className={primary}
                    onClick={() => {
                      close();
                      void navigate({ to: '/plan' });
                    }}
                  >
                    Plan today
                  </button>
                )}
                <button type="button" className={suggestPlan ? quiet : primary} onClick={close}>
                  {suggestPlan ? 'Not now' : 'Close'}
                </button>
              </div>
            </>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

