import { useSortable } from '@dnd-kit/sortable';
import { useNavigate } from '@tanstack/react-router';
import { CSS } from '@dnd-kit/utilities';
import { CalendarDays, Check, Clock, Flag, Pause, Plus, Repeat, Tally5, Target } from 'lucide-react';
import { toggleTaskTimer } from '@/features/focus/actions';
import { useTaskTime } from '@/features/focus/useTaskTime';
import { autoScheduleTask } from '@/data/commands/sessions';
import { useUi } from '@/app/uiStore';
import { bumpCounter, setBacklogPriority, setChannel, setCounter, setDailyPriority, setDueDay, setPlannedTime, setTaskCompleted, moveTask } from '@/data/commands/tasks';
import { dueLabel, shortDate } from '@/domain/dayLabels';
import { setSubtaskCompleted } from '@/data/commands/subtasks';
import { useNow } from '@/app/useNow';
import { PLANNING_CARD, WEEKLY_PLANNING_CARD, WEEKLY_REVIEW_CARD } from '@/data/commands/days';
import { linkTask } from '@/data/commands/objectives';
import { setActualForDay } from '@/data/commands/timer';
import { useParallelTimers, useRunningTimer, useTimeEntries } from '@/data/queries';
import { BACKLOG, type BacklogPriority, type DailyPriority, type Subtask, type Task } from '@/data/types';
import { BACKLOG_PRIORITIES } from '@/domain/backlog';
import { today } from '@/domain/clock';
import { formatHms, msToMinutes } from '@/domain/time';
import { useChannelMap, useSettings } from '@/data/ReferenceData';
import { formatClock, formatMinutes, toDay } from '@/domain/dates';
import { CheckCircle } from '@/ui/CheckCircle';
import { PopoverAnchor, PopoverContent, PopoverRoot } from '@/ui/Popover';
import { useTaskData } from './TaskData';
import { BacklogPriorityPicker, ChannelPicker, DatePicker, DueDatePicker, ObjectivePicker, PriorityPicker, TimePicker } from './pickers/pickers';
import { PRIORITY_LABELS } from './pickers/options';
import { useTaskFocus, type TaskActionKind } from './taskFocus';
import { useOpenTask } from './useOpenTask';

/** Priority shows as a soft coloured pill with its name. */
const PRIORITY_PILL: Record<DailyPriority, string> = {
  urgent: 'bg-over/12 text-over',
  priority: 'bg-accent-soft text-accent',
  normal: '',
  low: 'bg-hover text-ink-3',
};

const BACKLOG_PRIORITY_PILL: Record<BacklogPriority, string> = {
  urgent: 'bg-over/12 text-over',
  high: 'bg-warn/15 text-warn',
  medium: 'bg-accent-soft text-accent',
  low: 'bg-hover text-ink-3',
  none: '',
};

/** Actual and planned time on a card: "0:42 / 1:30". Ticks while this task's timer runs. */
function CardTime({ task, onOpen }: { task: Task; onOpen: (e: React.MouseEvent) => void }) {
  const { actual } = useTaskData();
  const timer = useRunningTimer();
  const alongside = useParallelTimers().find((t) => t.taskId === task.id);
  const running = timer?.taskId === task.id || !!alongside;
  const nowMs = useNow(1000, running);
  const tracked = actual.get(task.id);
  // A card on a day shows that day's time; in the backlog, all of it.
  const onDay = task.day === BACKLOG ? tracked?.totalMs : tracked?.byDay.get(task.day);
  // Finished entries are in `tracked`; the one still running is added here.
  const start = timer?.taskId === task.id ? timer.start : alongside?.start;
  const runningOnThisDay = start !== undefined && (task.day === BACKLOG || toDay(new Date(start)) === task.day);
  const actualMin = msToMinutes((onDay ?? 0) + (runningOnThisDay ? nowMs - start : 0));
  // Only planned time until some time has been tracked.
  const hasActual = actualMin > 0 || running || (onDay ?? 0) > 0;
  const empty = task.plannedMin === null && !hasActual;

  return (
    <button
      type="button"
      onClick={onOpen}
      data-testid="card-time"
      aria-label={task.plannedMin === null ? 'Set planned time' : `Planned time ${formatMinutes(task.plannedMin)}`}
      className={`tabular flex h-5 shrink-0 items-center gap-1 rounded px-1.5 text-[11.5px] ${
        running
          ? 'bg-done font-medium text-white'
          : empty
            ? 'text-ink-2 opacity-0 hover:bg-hover hover:text-ink focus-visible:opacity-100 group-hover:opacity-100'
            : 'bg-hover text-ink-2 hover:text-ink'
      }`}
    >
      {empty && <Clock size={13} />}
      {hasActual && <span>{formatMinutes(actualMin)}</span>}
      {hasActual && <span className={running ? '' : 'text-ink-3'}>/</span>}
      {!empty && <span>{task.plannedMin === null ? '–:––' : formatMinutes(task.plannedMin)}</span>}
    </button>
  );
}

/** Subtasks on a card, each with its own actual / planned time; the one being timed in green. */
function CardSubtasks({ task, items }: { task: Task; items: Subtask[] }) {
  const entries = useTimeEntries(task.id);
  const timer = useRunningTimer();
  const nowMs = useNow(1000, timer?.taskId === task.id && timer.subtaskId !== null);
  const spent = new Map<string, number>();
  for (const e of entries) if (e.subtaskId) spent.set(e.subtaskId, (spent.get(e.subtaskId) ?? 0) + ((e.end ?? nowMs) - e.start));
  return (
    <ul className="mt-1.5 flex flex-col gap-1">
      {items.map((s) => {
        const running = timer?.subtaskId === s.id;
        return (
          <li key={s.id} className="flex items-center gap-2">
            <CheckCircle
              size="sm"
              checked={s.completedAt !== null}
              onChange={(next) => void setSubtaskCompleted(s.id, next)}
              label={s.completedAt !== null ? `Reopen ${s.title}` : `Complete ${s.title}`}
            />
            <span className={`min-w-0 flex-1 truncate text-[13px] ${s.completedAt !== null ? 'text-ink-3 line-through' : 'text-ink-2'}`}>{s.title}</span>
            <span className="tabular shrink-0 text-[10.5px] text-ink-3">
              <span className={running ? 'font-medium text-done' : ''}>{formatMinutes(msToMinutes(spent.get(s.id) ?? 0))}</span>
              {' / '}
              {s.plannedMin === null ? '--:--' : formatMinutes(s.plannedMin)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** While this task is being timed: pause, and its actual time ticking beside the planned. */
function RunningFooter({ task }: { task: Task }) {
  const timer = useRunningTimer();
  const running = timer?.taskId === task.id;
  const time = useTaskTime(running ? task.id : undefined);
  if (!running) return null;
  return (
    <div data-testid="card-running" className="-mx-3 -mb-2.5 mt-2.5 flex items-center justify-between border-t border-line px-3 py-2">
      <button
        type="button"
        aria-label={`Pause ${task.title}`}
        onClick={(e) => {
          e.stopPropagation();
          void toggleTaskTimer(task.id);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className="grid h-7 w-7 place-items-center rounded-md text-ink-2 hover:bg-hover hover:text-ink"
      >
        <Pause size={15} />
      </button>
      <div className="flex gap-4 text-right">
        <span className="flex flex-col">
          <span className="text-[9.5px] font-medium uppercase tracking-wider text-ink-3">Actual</span>
          <span className="tabular text-[13px] text-done">{formatHms(time.totalMs)}</span>
        </span>
        <span className="flex flex-col">
          <span className="text-[9.5px] font-medium uppercase tracking-wider text-ink-3">Planned</span>
          <span className="tabular text-[13px] text-ink-2">{task.plannedMin === null ? '--:--' : formatMinutes(task.plannedMin)}</span>
        </span>
      </div>
    </div>
  );
}

/** "3/10" with a + to count one more. Green once the target is reached. */
export function CounterPill({ task }: { task: Task }) {
  const counter = task.counter;
  if (!counter) return null;
  const reached = counter.target !== null && counter.count >= counter.target;
  const what = counter.unit || 'counted';
  return (
    <span className="flex shrink-0 items-center gap-1">
      <span
        data-testid="counter"
        title={`${counter.count}${counter.target !== null ? ` of ${counter.target}` : ''} ${what}`}
        className={`tabular inline-flex h-5 items-center gap-1 rounded-full px-2 text-[11.5px] font-medium ${reached ? 'bg-done-soft text-done' : 'bg-hover text-ink-2'}`}
      >
        {reached ? <Check size={11} strokeWidth={3} aria-hidden /> : <Tally5 size={11} aria-hidden />}
        <span>
          {counter.count}
          {counter.target !== null && <span className="opacity-60">/{counter.target}</span>}
        </span>
      </span>
      <button
        type="button"
        aria-label={`Count one more for ${task.title}`}
        title="Count one more (+)"
        onClick={(e) => {
          e.stopPropagation();
          void bumpCounter(task.id, 1);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        className="grid h-5 w-5 place-items-center rounded-full border border-line text-ink-3 transition-colors hover:border-line-strong hover:bg-hover hover:text-ink"
      >
        <Plus size={11} strokeWidth={2.5} />
      </button>
    </span>
  );
}

/** A quick action on a hovered card: a grey icon, coloured when that thing is set. */
function CardIcon({ label, active, onClick, children }: { label: string; active?: string; onClick: (e: React.MouseEvent) => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      onPointerDown={(e) => e.stopPropagation()}
      className={`grid h-6 w-6 place-items-center rounded hover:bg-hover ${active ?? 'text-ink-3 hover:text-ink'}`}
    >
      {children}
    </button>
  );
}

/** What a task card shows. Used by the list and by the copy that follows the cursor while dragging. */
export function TaskCardBody({ task }: { task: Task }) {
  const { subtasks, sessions } = useTaskData();
  const channels = useChannelMap();
  const timeFormat = useSettings().timeFormat;
  // The first timebox on the day the card sits on.
  const scheduled = sessions.get(task.id)?.find((s) => s.day === task.day);
  const openAction = useTaskFocus((s) => s.openAction);
  const channel = task.channelId ? channels.get(task.channelId) : undefined;
  const items = subtasks.get(task.id) ?? [];
  const done = task.completedAt !== null;
  // A task on a day shows its daily priority; in the backlog, its backlog priority.
  const flag =
    task.day === BACKLOG
      ? task.backlogPriority !== 'none'
        ? { pill: BACKLOG_PRIORITY_PILL[task.backlogPriority], label: BACKLOG_PRIORITIES.find((p) => p.id === task.backlogPriority)!.label }
        : null
      : task.dailyPriority !== 'normal'
        ? { pill: PRIORITY_PILL[task.dailyPriority], label: PRIORITY_LABELS[task.dailyPriority] }
        : null;

  const open = (kind: TaskActionKind) => (e: React.MouseEvent) => {
    e.stopPropagation();
    openAction(task.id, kind);
  };

  const rollover = task.rolloverDays > 0 && (
    <span
      className="tabular grid h-[18px] min-w-[18px] place-items-center rounded-full bg-hover px-1 text-[11px] font-medium text-ink-2"
      title={`Rolled over ${task.rolloverDays} ${task.rolloverDays === 1 ? 'day' : 'days'} in a row`}
    >
      {task.rolloverDays}
    </span>
  );

  return (
    <>
      {/* Top: when it is on the calendar, and actual against planned time. */}
      <div className="flex min-h-5 items-center justify-between gap-2">
        {scheduled ? (
          <span
            className="time-pill tabular flex h-5 items-center rounded px-1.5 text-[11.5px]"
            style={{ '--tag': channel?.color ?? 'var(--ink-3)' } as React.CSSProperties}
            title="Scheduled on the calendar"
          >
            {formatClock(scheduled.startMin, timeFormat).toLowerCase()}
          </span>
        ) : (
          <span />
        )}
        <CardTime task={task} onOpen={open('planned')} />
      </div>

      <p className={`mt-1 break-words text-[14.5px] leading-snug transition-colors duration-200 ${done ? 'text-ink-3 line-through' : 'text-ink'}`}>{task.title}</p>

      {items.length > 0 && <CardSubtasks task={task} items={items} />}

      {/* Bottom: complete, then what is set on the task; on hover, quick actions instead. The channel on the right. */}
      <div className="mt-2 flex items-center justify-between gap-2">
        <span className="flex min-w-0 items-center gap-1.5">
          <CheckCircle checked={done} onChange={(next) => void setTaskCompleted(task.id, next)} label={done ? `Reopen ${task.title}` : `Complete ${task.title}`} />
          <span className="flex min-w-0 items-center gap-1.5 group-hover:hidden group-data-[selected]:hidden">
            {flag && (
              <button
                type="button"
                onClick={open('priority')}
                aria-label={flag.label}
                title="Priority"
                className={`rounded px-1.5 py-px text-[11px] font-medium ${flag.pill}`}
              >
                {flag.label}
              </button>
            )}
            {task.seriesId && (
              <span className="text-ink-3" title="Repeats">
                <Repeat size={12} aria-label="Repeats" />
              </span>
            )}
            {task.objectiveId && (
              <button type="button" onClick={open('objective')} title="Linked to a weekly objective" className="flex items-center gap-1 rounded text-[11px] font-medium text-ink-2 hover:text-ink">
                <Target size={11} /> This week
              </button>
            )}
          </span>
          {task.kind !== 'ritual' && (
            <span className="hidden items-center gap-0.5 group-hover:flex group-data-[selected]:flex">
              <CardIcon label="Change date" onClick={open('date')}>
                <CalendarDays size={15} />
              </CardIcon>
              <CardIcon
                label={scheduled ? 'Scheduled' : 'Timebox'}
                onClick={(e) => {
                  e.stopPropagation();
                  if (scheduled) return;
                  void autoScheduleTask(task.id, { allowSplit: true }).then((result) => {
                    if (result === 'no-room') useUi.getState().setNoRoomTask(task.id);
                  });
                }}
              >
                <Clock size={15} />
              </CardIcon>
              <CardIcon label="Set priority" active={flag?.pill.split(' ').find((c) => c.startsWith('text-'))} onClick={open('priority')}>
                <Flag size={15} fill={flag ? 'currentColor' : 'none'} />
              </CardIcon>
              <CardIcon label="Link to objective" active={task.objectiveId ? 'text-accent' : undefined} onClick={open('objective')}>
                <Target size={15} />
              </CardIcon>
              {!task.counter && (
                <CardIcon
                  label="Add a counter"
                  onClick={(e) => {
                    e.stopPropagation();
                    void setCounter(task.id, { count: 0, target: null, unit: '' });
                  }}
                >
                  <Tally5 size={15} />
                </CardIcon>
              )}
              {task.seriesId && (
                <span className="px-0.5 text-ink-3" title="Repeats">
                  <Repeat size={13} aria-hidden />
                </span>
              )}
            </span>
          )}
          <CounterPill task={task} />
          {rollover}
          {task.dueDay && (
            <button
              type="button"
              onClick={open('due')}
              title="Due date"
              aria-label={dueLabel(task.dueDay, today())}
              className={`tabular shrink-0 rounded px-0.5 text-[12.5px] hover:bg-hover ${!done && task.dueDay <= today() ? 'text-over' : 'text-ink-2'}`}
            >
              {shortDate(task.dueDay)}
            </button>
          )}
        </span>
        {channel && (
          <button type="button" onClick={open('channel')} aria-label={`Channel ${channel.name}`} className="flex min-w-0 items-center gap-0.5 rounded text-[12.5px] text-ink-2 hover:text-ink">
            <span className="font-semibold" style={{ color: channel.color }}>
              #
            </span>
            <span className="truncate">{channel.name}</span>
          </button>
        )}
      </div>
      <RunningFooter task={task} />
    </>
  );
}

const ACTION_LABEL: Record<TaskActionKind, string> = {
  actual: 'Actual time',
  planned: 'Planned time',
  channel: 'Channel',
  date: 'Move to',
  priority: 'Priority',
  objective: 'Weekly objective',
  due: 'Due date',
};

function ActionPicker({ task, kind, onDone }: { task: Task; kind: TaskActionKind; onDone: () => void }) {
  const then = (work: Promise<void>) => void work.finally(onDone);
  switch (kind) {
    case 'actual':
      // Time is logged against the day the card is on (today, for the backlog).
      return <TimePicker value={0} onPick={(m) => then(setActualForDay(task.id, task.day === BACKLOG ? today() : task.day, m))} clearLabel="No time tracked" />;
    case 'planned':
      return <TimePicker value={task.plannedMin} onPick={(m) => then(setPlannedTime(task.id, m))} />;
    case 'channel':
      return <ChannelPicker value={task.channelId} onPick={(id) => then(setChannel(task.id, id))} />;
    case 'date':
      return <DatePicker onPick={(day) => then(moveTask(task.id, day))} />;
    case 'due':
      return <DueDatePicker value={task.dueDay ?? null} onPick={(day) => then(setDueDay(task.id, day))} />;
    case 'objective':
      return <ObjectivePicker value={task.objectiveId} onPick={(id) => then(linkTask(task.id, id))} />;
    case 'priority':
      return task.day === BACKLOG ? (
        <BacklogPriorityPicker onPick={(p) => then(setBacklogPriority(task.id, p))} />
      ) : (
        <PriorityPicker onPick={(p) => then(setDailyPriority(task.id, p))} />
      );
  }
}

export const cardClass =
  'group cursor-pointer rounded-lg border border-line bg-surface px-3 py-2.5 shadow-card transition-[border-color,box-shadow] hover:border-line-strong';

/** A task card in a list: draggable, hoverable, and the anchor for its own pickers. */
export function TaskCard({ task }: { task: Task }) {
  const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id: task.id });
  const selected = useTaskFocus((s) => s.selectedId === task.id);
  const actionKind = useTaskFocus((s) => (s.action?.taskId === task.id ? s.action.kind : null));
  const closeAction = useTaskFocus((s) => s.closeAction);
  const setHovered = useTaskFocus((s) => s.setHovered);
  const openTask = useOpenTask();
  const navigate = useNavigate();
  // A ritual's card is a record of it; clicking goes back to that ritual.
  const openRitual = (card: Task) => {
    if (card.title === PLANNING_CARD && card.day !== BACKLOG) void navigate({ to: '/plan', search: { date: card.day } });
    else if (card.title === WEEKLY_PLANNING_CARD) void navigate({ to: '/weekly/plan' });
    else if (card.title === WEEKLY_REVIEW_CARD) void navigate({ to: '/weekly/review' });
    else void navigate({ to: '/shutdown' });
  };

  return (
    <PopoverRoot open={actionKind !== null} onOpenChange={(next) => !next && closeAction()}>
      <PopoverAnchor asChild>
        <div
          ref={setNodeRef}
          style={{ transform: CSS.Translate.toString(transform), transition }}
          {...listeners}
          data-task-id={task.id}
          data-testid="task"
          data-selected={selected || undefined}
          onMouseEnter={() => setHovered(task.id)}
          // A card that appears under a resting pointer (after a drop, say) gets no enter event, so movement counts too.
          onMouseMove={() => useTaskFocus.getState().hoveredId !== task.id && setHovered(task.id)}
          onMouseLeave={() => useTaskFocus.getState().hoveredId === task.id && setHovered(null)}
          onClick={() => (task.kind === 'ritual' ? openRitual(task) : openTask(task.id))}
          className={`${cardClass} animate-card ${task.kind === 'ritual' ? 'opacity-60 hover:opacity-100' : ''} ${isDragging ? 'opacity-40' : ''} ${selected ? 'border-accent ring-1 ring-accent' : ''}`}
        >
          <TaskCardBody task={task} />
        </div>
      </PopoverAnchor>
      {actionKind && (
        <PopoverContent side="right" label={ACTION_LABEL[actionKind]}>
          <ActionPicker task={task} kind={actionKind} onDone={closeAction} />
        </PopoverContent>
      )}
    </PopoverRoot>
  );
}
