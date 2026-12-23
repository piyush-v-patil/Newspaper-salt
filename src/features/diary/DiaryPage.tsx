import { useLiveQuery } from 'dexie-react-hooks';
import { Pencil, Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NavToggle } from '@/app/LeftNav';
import { useToday } from '@/app/useToday';
import { updateDayRecord } from '@/data/commands/days';
import { db } from '@/data/db';
import { useDayRecord } from '@/data/queries';
import type { DayRecord } from '@/data/types';
import { longDayLabel, type Day } from '@/domain/dates';
import { DiaryEditor } from './DiaryEditor';

const SAVE_AFTER_MS = 600;

/** One day's entry, saved a moment after each change (and when leaving it). */
function EntryEditor({ day, saved, autoFocus = false, minRows }: { day: Day; saved: string; autoFocus?: boolean; minRows?: number }) {
  const [text, setText] = useState(saved);
  const pending = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const flush = () => {
    clearTimeout(timer.current);
    if (pending.current !== null) void updateDayRecord(day, { reflection: pending.current });
    pending.current = null;
  };
  // A change from another device shows up, unless you are mid-edit.
  useEffect(() => {
    if (pending.current === null) setText(saved);
  }, [saved]);
  useEffect(() => flush, []); // eslint-disable-line react-hooks/exhaustive-deps
  const change = (next: string) => {
    setText(next);
    pending.current = next;
    clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_AFTER_MS);
  };
  return (
    <div onBlur={flush}>
      <DiaryEditor day={day} value={text} onChange={change} autoFocus={autoFocus} minRows={minRows} />
    </div>
  );
}

function PastEntry({ record }: { record: DayRecord }) {
  const [editing, setEditing] = useState(false);
  return (
    <article data-testid="diary-entry" className="group flex flex-col gap-2">
      <h2 className="flex items-center gap-2 text-[15px] font-semibold tracking-tight">
        {longDayLabel(record.day)}
        {record.mood && <span aria-label="Mood">{record.mood}</span>}
        {!editing && (
          <button
            type="button"
            aria-label={`Edit the entry for ${longDayLabel(record.day)}`}
            onClick={() => setEditing(true)}
            className="ml-1 grid h-6 w-6 place-items-center rounded text-ink-3 opacity-0 hover:bg-hover hover:text-ink focus-visible:opacity-100 group-hover:opacity-100"
          >
            <Pencil size={13} />
          </button>
        )}
      </h2>
      {editing ? (
        <EntryEditor day={record.day} saved={record.reflection} autoFocus minRows={4} />
      ) : (
        <p className="whitespace-pre-wrap text-[14.5px] leading-relaxed text-ink-2">{record.reflection}</p>
      )}
    </article>
  );
}

/** A diary: one entry a day, typed or dictated. Today's at the top; earlier days below, searchable. */
export function DiaryPage() {
  const today = useToday();
  const todayRecord = useDayRecord(today);
  const [query, setQuery] = useState('');
  const past = useLiveQuery(
    async () => (await db.days.filter((d) => d.day !== today && d.reflection.trim() !== '').toArray()).sort((a, b) => (a.day < b.day ? 1 : -1)),
    [today],
  );
  const q = query.trim().toLowerCase();
  const shown = (past ?? []).filter((d) => !q || d.reflection.toLowerCase().includes(q) || longDayLabel(d.day).toLowerCase().includes(q));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-line px-6">
        <NavToggle />
        <h1 className="text-[16px] font-semibold tracking-tight">Diary</h1>
        <label className="ml-auto flex h-8 w-[240px] items-center gap-2 rounded-md border border-line bg-surface px-2.5 text-ink-3 focus-within:border-accent">
          <Search size={14} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search past entries" aria-label="Search past entries" className="min-w-0 flex-1 bg-transparent text-[13px] text-ink outline-none" />
        </label>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[640px] flex-col gap-10 px-6 py-8">
          <section aria-label="Today’s entry" className="flex flex-col gap-3">
            <h2 className="flex items-center gap-2 text-[18px] font-semibold tracking-tight">
              {longDayLabel(today)}
              {todayRecord?.mood && <span aria-label="Mood">{todayRecord.mood}</span>}
            </h2>
            {todayRecord && <EntryEditor key={today} day={today} saved={todayRecord.reflection} />}
          </section>

          <section aria-label="Earlier entries" className="flex flex-col gap-7">
            {past && past.length === 0 && <p className="text-[14px] text-ink-3">Earlier days’ entries will collect here.</p>}
            {past && past.length > 0 && shown.length === 0 && <p className="text-[14px] text-ink-3">No entries mention “{query.trim()}”.</p>}
            {shown.map((record) => (
              <PastEntry key={record.day} record={record} />
            ))}
          </section>
        </div>
      </div>
    </div>
  );
}
