import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { Suspense, useEffect, useState } from 'react';
import { ReferenceDataProvider, useProfile, useSettings } from '@/data/ReferenceData';
import { NoRoomDialog } from '@/features/calendar/NoRoomDialog';
import { FocusBar } from '@/features/focus/FocusBar';
import { FocusNudges } from '@/features/focus/FocusNudges';
import { ShortcutSheet } from '@/features/help/ShortcutSheet';
import { CommandPalette } from '@/features/palette/CommandPalette';
import { RitualPrompt } from '@/features/rituals/RitualPrompt';
import { WelcomeBack } from '@/features/rituals/WelcomeBack';
import { useMorningNudge } from '@/features/rituals/useMorningNudge';
import { noteActive } from '@/features/rituals/visit';
import { today } from '@/domain/clock';
import { AddTaskWindow } from '@/features/task/AddTaskWindow';
import { TaskDndRoot } from '@/features/task/TaskDnd';
import { TaskPage } from '@/features/task/TaskPage';
import { useTaskShortcuts } from '@/features/task/useTaskShortcuts';
import { Celebration } from '@/ui/Celebration';
import { LeftNav } from './LeftNav';
import { RightPanel } from './RightPanel';
import { UndoToast } from './UndoToast';
import { useTheme } from './theme';
import { useAutoBackup } from './useAutoBackup';
import { useIdleDim } from './useIdleDim';
import { useSync } from '@/sync/useSync';
import { FirstSyncChoice } from '@/features/settings/AccountSettings';
import { useDayChange } from './useToday';
import { useDesktop } from './useDesktop';
import { useLayout } from './useLayout';
import { useGlobalShortcuts } from './useGlobalShortcuts';

/** Loads shared data first, so everything inside can rely on it being there. */
export function Shell() {
  // The floating focus bar is a window of its own with nothing around it.
  const floating = useRouterState({ select: (s) => s.location.pathname === '/focusbar' });
  if (floating) {
    return (
      <ReferenceDataProvider>
        <Suspense fallback={null}>
          <Outlet />
        </Suspense>
      </ReferenceDataProvider>
    );
  }
  return (
    <ReferenceDataProvider>
      <TaskDndRoot>
        <ShellBody />
      </TaskDndRoot>
    </ReferenceDataProvider>
  );
}

/** Notes when the person comes back to the app: the window shown or focused, or a click or key press. */
function useAttention() {
  useEffect(() => {
    let lastNoted = 0;
    const note = () => {
      if (document.hidden || Date.now() - lastNoted < 30_000) return;
      lastNoted = Date.now();
      noteActive(today());
    };
    const events = ['focus', 'visibilitychange', 'pointerdown', 'keydown'] as const;
    for (const name of events) (name === 'visibilitychange' ? document : window).addEventListener(name, note);
    return () => {
      for (const name of events) (name === 'visibilitychange' ? document : window).removeEventListener(name, note);
    };
  }, []);
}

function ShellBody() {
  // Before anything renders: has the app been away long enough to say welcome back?
  useState(() => !document.hidden && noteActive(today()));
  useAttention();
  useTheme();
  useAutoBackup();
  useMorningNudge();
  useIdleDim(useSettings().dimIdleMenus ?? true);
  useSync();
  useGlobalShortcuts();
  useTaskShortcuts();
  useDayChange();
  useDesktop();
  // Focus mode clears the panels away; the navigation still slides in from the left edge.
  // The same goes for the rituals, which bring their own columns.
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const { compactNav } = useLayout();
  const focusing = /^\/(focus|plan|shutdown|weekly|welcome)/.test(pathname);

  // Until the first plan is made, setup is the only way in.
  const navigate = useNavigate();
  const settingUp = useProfile().onboardingCompletedAt === null;
  useEffect(() => {
    if (settingUp && !/^\/(welcome|plan)/.test(pathname)) void navigate({ to: '/welcome', replace: true });
  }, [settingUp, pathname, navigate]);

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-canvas text-ink">
      <div className="relative flex min-h-0 flex-1">
        <LeftNav hidden={focusing || compactNav} />
        <main className="flex min-w-0 flex-1 flex-col">
          <Suspense fallback={null}>
            <Outlet />
          </Suspense>
        </main>
        {!focusing && <RightPanel />}
        <FocusNudges />
        <UndoToast />
      </div>
      <FirstSyncChoice />
      {!focusing && <FocusBar />}
      <AddTaskWindow />
      <TaskPage />
      <NoRoomDialog />
      <RitualPrompt />
      <WelcomeBack />
      <CommandPalette />
      <ShortcutSheet />
      <Celebration />
    </div>
  );
}
