import { createStore } from 'zustand/vanilla';
import type { ChatExchange, ChatHistory, ChatThread } from './contracts.ts';

type ChatSession = {
  thread: ChatThread | null;
  prompt: string;
  withoutSelection: boolean;
  exchanges: ChatExchange[];
  running: boolean;
  activity: string;
  historyLoading: boolean;
  historyError: string;
  cursor: string | null;
  handoff?: { text: string; message: string } | undefined;
};

export function createChatStore(gameId: string) {
  const storageKey = 'aigdk-chat:' + gameId;
  let savedId: string | null = null;
  try { savedId = localStorage.getItem(storageKey); } catch {
    // The chat can still be used when browser storage is unavailable.
  }

  return createStore<ChatSession & { actions: {
    selectThread: (thread: ChatThread | null) => void;
    switchThread: (thread: ChatThread | null) => void;
    setPrompt: (value: string | ((current: string) => string)) => void;
    toggleSelection: () => void;
    startHistory: () => void;
    receiveHistory: (result: ChatHistory, prepend: boolean) => void;
    failHistory: (error: string) => void;
    finishHistory: () => void;
    beginTurn: (turn: ChatExchange) => void;
    updateTurn: (index: number, change: (turn: ChatExchange) => ChatExchange) => void;
    setActivity: (text: string) => void;
    handOffTurn: (index: number, draft: string, handoff: NonNullable<ChatSession['handoff']>) => void;
    finishTurn: () => void;
  } }>()((set) => {
    function rememberThread(thread: ChatThread | null) {
      try {
        if (thread) localStorage.setItem(storageKey, thread.id);
        else localStorage.removeItem(storageKey);
      } catch {
        // Keep the selected thread in memory for this visit.
      }
    }

    return {
      thread: savedId ? { id: savedId, title: 'Codex' } : null,
      prompt: '',
      withoutSelection: false,
      exchanges: [],
      running: false,
      activity: '',
      historyLoading: false,
      historyError: '',
      cursor: null,
      actions: {
        selectThread(thread) {
          rememberThread(thread);
          set({ thread });
        },
        switchThread(thread) {
          rememberThread(thread);
          set({
            thread, historyLoading: !!thread, historyError: '', handoff: undefined,
            cursor: null, exchanges: [], prompt: '',
          });
        },
        setPrompt: (value) => set(({ prompt }) => ({ prompt: typeof value === 'string' ? value : value(prompt) })),
        toggleSelection: () => set(({ withoutSelection }) => ({ withoutSelection: !withoutSelection })),
        startHistory: () => set({ historyLoading: true, historyError: '' }),
        receiveHistory: (result, prepend) => set(({ exchanges }) => ({
          thread: result.thread,
          exchanges: prepend ? [...result.exchanges, ...exchanges] : result.exchanges,
          cursor: result.nextCursor,
        })),
        failHistory: (historyError) => set({ historyError }),
        finishHistory: () => set({ historyLoading: false }),
        beginTurn: (turn) => set(({ exchanges }) => ({
          exchanges: [...exchanges, turn], prompt: '', running: true, activity: 'Connecting to Codex…',
        })),
        updateTurn: (index, change) => set(({ exchanges }) => ({
          exchanges: exchanges.map((turn, position) => position === index ? change(turn) : turn),
        })),
        setActivity: (activity) => set({ activity }),
        handOffTurn: (index, draft, handoff) => set(({ exchanges, prompt }) => ({
          handoff, prompt: prompt || draft, exchanges: exchanges.filter((_, position) => position !== index),
        })),
        finishTurn: () => set({ running: false, activity: '' }),
      },
    };
  });
}
