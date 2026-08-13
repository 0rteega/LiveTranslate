/*
|--------------------------------------------------------------------------
| useListenerRuntime
|--------------------------------------------------------------------------
|
| React bridge for the Listener Runtime.
|
| Responsibilities
| ----------------
|
| • Own one ListenerRuntime instance
| • Expose runtime state
| • Bridge runtime translations into React state
| • Expose audio unlock for user-gesture initiated playback
| • Cleanup on unmount
|
| Does NOT implement runtime logic.
|
*/

import {
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ListenerRuntime,
  ListenerRuntimeState,
  type ListenerConnectionOptions,
} from "../runtime/listener-runtime";

import type {
  TranslationMessage,
} from "../types/messages";

/* -------------------------------------------------------------------------- */

export interface ListenerRuntimeSnapshot {
  state: ListenerRuntimeState;

  playing: boolean;

  queueLength: number;
}

/* -------------------------------------------------------------------------- */

export function useListenerRuntime() {
  const [
    messages,
    setMessages,
  ] = useState<
    TranslationMessage[]
  >([]);

  const [
    sessionEnded,
    setSessionEnded,
  ] = useState(false);

  const runtime =
    useMemo(
      () =>
        new ListenerRuntime({
          onTranslation:
            (
              message:
                TranslationMessage,
            ) => {
              setMessages(
                (current) => [
                  ...current,
                  message,
                ],
              );
            },

          onSessionEnded:
            () => {
              setSessionEnded(true);
            },
        }),
      [],
    );

  const [
    snapshot,
    setSnapshot,
  ] = useState(
    runtime.snapshot(),
  );

  useEffect(() => {
    const updateSnapshot = () => {
      setSnapshot(
        runtime.snapshot(),
      );
    };

    const unsubscribe =
      runtime.subscribe(
        updateSnapshot,
      );

    updateSnapshot();

    return () => {
      unsubscribe();

      runtime.destroy();
    };
  }, [runtime]);

  /* ---------------------------------------------------------------------- */

  const connect = (
    options:
      ListenerConnectionOptions,
  ) => {
    setSessionEnded(false);

    runtime.connect(
      options,
    );
  };

  const disconnect = () => {
    runtime.disconnect();
  };

  const enableAudio = () => {
    runtime.enableAudio();
  };

  const disableAudio = () => {
    runtime.disableAudio();
  };

  const unlockAudio =
    async (): Promise<boolean> => {
      return runtime.unlockAudio();
    };

  const clear = () => {
    runtime.clear();
  };

  const clearMessages = () => {
    setMessages([]);
  };

  const clearSessionEnded = () => {
    setSessionEnded(false);
  };

  /* ---------------------------------------------------------------------- */

  return {
    runtime,

    snapshot,

    messages,

    sessionEnded,

    connect,

    disconnect,

    enableAudio,

    disableAudio,

    unlockAudio,

    clear,

    clearMessages,

    clearSessionEnded,
  };
}