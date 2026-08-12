/*
|--------------------------------------------------------------------------
| Listener Runtime Events
|--------------------------------------------------------------------------
|
| Shared contracts between the listener runtime subsystems.
|
*/

import type {
  QueuedAudio,
} from "../types/audio";

/* -------------------------------------------------------------------------- */

export type ListenerRuntimeEvent =
  | ListenerAudioQueuedEvent
  | ListenerPlaybackStartedEvent
  | ListenerPlaybackFinishedEvent
  | ListenerPlaybackErrorEvent;

/* -------------------------------------------------------------------------- */

export interface ListenerAudioQueuedEvent {
  type: "audio_queued";

  audio: QueuedAudio;

  queueLength: number;
}

/* -------------------------------------------------------------------------- */

export interface ListenerPlaybackStartedEvent {
  type: "playback_started";

  audio: QueuedAudio;
}

/* -------------------------------------------------------------------------- */

export interface ListenerPlaybackFinishedEvent {
  type: "playback_finished";

  audio: QueuedAudio;
}

/* -------------------------------------------------------------------------- */

export interface ListenerPlaybackErrorEvent {
  type: "playback_error";

  audio: QueuedAudio;

  error: unknown;
}