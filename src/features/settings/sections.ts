/** The sections of Settings, in order. Kept apart so the address bar can be checked without loading the page itself. */
export const SETTINGS_SECTIONS = [
  { id: 'general', label: 'General' },
  { id: 'account', label: 'Account & sync' },
  { id: 'tasks', label: 'Tasks' },
  { id: 'schedule', label: 'Schedule' },
  { id: 'rituals', label: 'Rituals' },
  { id: 'calendar', label: 'Calendar' },
  { id: 'focus', label: 'Focus' },
  { id: 'channels', label: 'Channels' },
  { id: 'shortcuts', label: 'Shortcuts' },
  { id: 'data', label: 'Your data' },
] as const;
export type SettingsSection = (typeof SETTINGS_SECTIONS)[number]['id'];
