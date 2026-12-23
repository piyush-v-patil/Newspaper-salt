import { useEffect, useRef, useState } from 'react';

// The browser's speech recognition (Chrome, Edge). Not in every browser, and not always in the Windows app's view.
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start(): void;
  stop(): void;
  onresult: ((event: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}
type RecognitionCtor = new () => Recognition;

function recognitionClass(): RecognitionCtor | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface Dictation {
  /** Speech recognition is available here. */
  supported: boolean;
  listening: boolean;
  /** Words heard but not settled yet, shown faintly. */
  interim: string;
  /** Why it stopped, in plain words, if something went wrong. */
  problem: string | null;
  start: () => void;
  stop: () => void;
}

const PROBLEMS: Record<string, string> = {
  'not-allowed': 'The microphone is blocked. Allow it for this site in the browser, or use your device’s own dictation.',
  'service-not-allowed': 'Speech recognition isn’t available here. On Windows, press Win + H to dictate instead.',
  network: 'Speech recognition needs an internet connection. On Windows, Win + H works too.',
  'audio-capture': 'No microphone was found.',
};

/** Turns speech into text as you talk; each settled phrase is handed to `onText`. */
export function useDictation(onText: (text: string) => void): Dictation {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [problem, setProblem] = useState<string | null>(null);
  const recognition = useRef<Recognition | null>(null);
  const deliver = useRef(onText);
  deliver.current = onText;
  const Ctor = typeof window === 'undefined' ? null : recognitionClass();

  useEffect(() => () => recognition.current?.stop(), []);

  const start = () => {
    if (!Ctor || listening) return;
    const r = new Ctor();
    r.lang = navigator.language || 'en-US';
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (event) => {
      let pending = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) deliver.current(result[0].transcript.trim());
        else pending += result[0].transcript;
      }
      setInterim(pending.trim());
    };
    r.onerror = (event) => {
      if (event.error !== 'no-speech' && event.error !== 'aborted') setProblem(PROBLEMS[event.error] ?? 'Dictation stopped unexpectedly. Try again.');
    };
    r.onend = () => {
      setListening(false);
      setInterim('');
      recognition.current = null;
    };
    setProblem(null);
    recognition.current = r;
    try {
      r.start();
      setListening(true);
    } catch {
      setProblem('Dictation couldn’t start. Try again.');
    }
  };

  const stop = () => recognition.current?.stop();
  return { supported: Ctor !== null, listening, interim, problem, start, stop };
}
