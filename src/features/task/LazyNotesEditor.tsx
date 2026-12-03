import { lazy, Suspense, type ComponentProps } from 'react';

// The rich-text editor is the largest piece of the app; it loads when a task is first opened.
const NotesEditor = lazy(() => import('./NotesEditor').then((m) => ({ default: m.NotesEditor })));

export function LazyNotesEditor(props: ComponentProps<typeof NotesEditor>) {
  return (
    <Suspense fallback={<div className="min-h-[60px] text-[14px] text-ink-3">Notes…</div>}>
      <NotesEditor {...props} />
    </Suspense>
  );
}
