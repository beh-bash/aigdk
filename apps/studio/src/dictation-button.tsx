import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { Button } from './button.tsx';

interface Recognition {
  lang: string;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type RecognitionWindow = Window & {
  SpeechRecognition?: new () => Recognition;
  webkitSpeechRecognition?: new () => Recognition;
};

export function DictationButton({ active, disabled, onListening, onText }: {
  active: boolean;
  disabled: boolean;
  onListening: (listening: boolean) => void;
  onText: (text: string) => void;
}) {
  const browser = window as RecognitionWindow;
  const Recognizer = browser.SpeechRecognition ?? browser.webkitSpeechRecognition;
  const recognition = useRef<Recognition>(null);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!active) return;
    return () => { recognition.current?.abort(); };
  }, [active]);

  if (!Recognizer) return null;

  function toggle() {
    if (recognition.current) {
      recognition.current.stop();
      return;
    }
    if (!Recognizer) return;
    setError('');
    const next = new Recognizer();
    next.lang = navigator.language;
    next.onresult = (event) => {
      const text = Array.from(event.results, (result) => result[0]?.transcript ?? '').join(' ').trim();
      if (text) onText(text);
    };
    next.onerror = (event) => {
      if (event.error !== 'aborted') {
        setError(event.error === 'not-allowed' ? 'The browser blocked microphone access.'
          : 'Dictation is unavailable. You can still type in the prompt.');
      }
    };
    function finish() {
      if (recognition.current !== next) return;
      recognition.current = null;
      setListening(false);
      onListening(false);
    }
    next.onend = finish;
    recognition.current = next;
    try {
      next.start();
      setListening(true);
      onListening(true);
    } catch {
      finish();
      setError('The browser could not start dictation.');
    }
  }

  return <>
    {error && <span className="dictation-note" role="status">{error}</span>}
    <Button variant="ghost" size="icon" aria-label={listening ? 'Stop dictation' : 'Dictate message'}
      title={listening ? 'Stop dictation' : 'Dictate message'} aria-pressed={listening}
      disabled={disabled} onClick={toggle}>
      {listening ? <MicOff aria-hidden="true" /> : <Mic aria-hidden="true" />}
    </Button>
  </>;
}
