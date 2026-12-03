import { create } from 'zustand';
import { daysBetween, type Day } from '@/domain/dates';

const LAST_SEEN = 'pi-last-seen';
/** Two calendar days apart means at least one whole day passed without opening the app. */
export const AWAY_AFTER_DAYS = 2;

interface Visit {
  /** The last day the app was open before this visit, when that was a while ago. */
  awaySince: Day | null;
  /** The welcome-back card is showing. */
  welcomeOpen: boolean;
  /** After a welcome back, nothing else pops up for the rest of this visit. */
  quiet: boolean;
}

export const useVisit = create<Visit>(() => ({ awaySince: null, welcomeOpen: false, quiet: false }));

function read(): Day | null {
  try {
    return localStorage.getItem(LAST_SEEN);
  } catch {
    return null;
  }
}

/**
 * The person is looking at the app (it is visible and they focused, clicked
 * or typed). If the last time was a while ago, the welcome-back card opens.
 * The Windows app runs in the tray all day, so only real attention counts.
 */
export function noteActive(today: Day): void {
  const last = read();
  if (last === today) return;
  if (last && daysBetween(last, today) >= AWAY_AFTER_DAYS && !useVisit.getState().welcomeOpen) {
    useVisit.setState({ awaySince: last, welcomeOpen: true, quiet: true });
  }
  try {
    localStorage.setItem(LAST_SEEN, today);
  } catch {
    /* without storage, every visit is a first visit */
  }
}
