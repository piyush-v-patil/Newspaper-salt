import { ListChecks, Mic, Square } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Day } from '@/domain/dates';
import { platform } from '@/platform';
import { formatFacts, readDayFacts } from './dayFacts';
import { useDictation } from './dictation';

interface Props {
  day: Day;
  value: string;
  onChange: (text: string) => void;
  label?: string;
  placeholder?: string;
  autoFocus?: boolean;
  minRows?: number;
}

/**
 * A day's diary entry: type it, or press the mic and say it. An empty entry
 * can start from one line of the day's facts; everything else stays as said.
 */
export function DiaryEditor({ day, value, onChange, label = 'Diary entry', placeholder = 'What happened today? Type, or press the mic and say it.', autoFocus = false, minRows = 6 }: Props) {
  const area = useRef<HTMLTextAreaElement>(null);
  const latest = useRef(value);
  latest.current = value;
  const [facts, setFacts] = useState('');
  const [hint, setHint] = useState<string | null>(null);

  // Each settled phrase goes at the end, as a new sentence.
  const dictation = useDictation((text) => {
    if (!text) return;
    const current = latest.current;
    const joiner = !current ? '' : /[\s\n]$/.test(current) ? '' : current.trim().endsWith('.') || current.trim().endsWith('?') || current.trim().endsWith('!') ? ' ' : '. ';
    onChange(current + joiner + text.charAt(0).toUpperCase() + text.slice(1));
  });

  useEffect(() => {
    void readDayFacts(day).then((f) => setFacts(formatFacts(f)));
  }, [day, value === '']);

  // Grows with the text.
  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(el.scrollHeight, minRows * 24)}px`;
  }, [value, dictation.interim, minRows]);

  const micUnavailable = () => {
    area.current?.focus();
    setHint(platform.kind === 'desktop' ? 'Press Win + H to dictate with Windows, then speak.' : 'This browser can’t dictate. Try Chrome or Edge, or your device’s own dictation.');
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <textarea
          ref={area}
          value={value}
          autoFocus={autoFocus}
          onChange={(e) => onChange(e.target.value)}
          aria-label={label}
          placeholder={placeholder}
          className="w-full resize-none rounded-lg border border-line bg-surface px-3.5 py-3 text-[15px] leading-relaxed outline-none focus:border-accent"
        />
        {dictation.interim && (
          <p aria-live="polite" className="pointer-events-none px-3.5 pb-2 text-[14px] italic text-ink-3">
            {dictation.interim}…
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {dictation.listening ? (
          <button type="button" onClick={dictation.stop} className="flex h-9 items-center gap-2 rounded-full bg-over px-4 text-[13.5px] font-medium text-white">
            <Square size={12} fill="currentColor" /> Stop dictating
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" aria-hidden />
          </button>
        ) : (
          <button
            type="button"
            onClick={dictation.supported ? dictation.start : micUnavailable}
            className="flex h-9 items-center gap-2 rounded-full border border-line-strong px-4 text-[13.5px] font-medium text-ink hover:bg-hover"
          >
            <Mic size={15} /> Dictate
          </button>
        )}
        {value.trim() === '' && facts && (
          <button
            type="button"
            onClick={() => onChange(`${facts}.\n\n`)}
            title={facts}
            className="flex h-9 items-center gap-2 rounded-full px-3 text-[13px] text-ink-2 hover:bg-hover hover:text-ink"
          >
            <ListChecks size={15} /> Start with today’s facts
          </button>
        )}
      </div>
      {(dictation.problem || hint) && (
        <p role="status" className="text-[12.5px] text-ink-2">
          {dictation.problem ?? hint}
        </p>
      )}
    </div>
  );
}
