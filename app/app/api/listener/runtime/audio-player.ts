/*
|--------------------------------------------------------------------------
| Listener Audio Player
|--------------------------------------------------------------------------
|
| Plays a single audio chunk.
|
| Responsibilities
| ----------------
|
| • Own one HTMLAudioElement
| • Play one audio chunk
| • Report playback events
|
| Not responsible for:
|
| • Queue management
| • Runtime orchestration
| • React
| • UI
|
*/

import type {
  QueuedAudio,
} from "../types/audio";

/* -------------------------------------------------------------------------- */
/* Listener Audio Player                                                      */
/* -------------------------------------------------------------------------- */

export class ListenerAudioPlayer {
  private player:
    HTMLAudioElement | null =
      null;

  private playing =
    false;

  onFinished?: (
    audio: QueuedAudio,
  ) => void;

  onError?: (
    audio: QueuedAudio,
    error: unknown,
  ) => void;

  constructor() {}

  /* ---------------------------------------------------------------------- */

  private getPlayer():
    HTMLAudioElement {
    if (!this.player) {
      this.player =
        new Audio();

      this.player.preload =
        "auto";
    }

    return this.player;
  }

  /* ---------------------------------------------------------------------- */

  play(
    audio: QueuedAudio,
  ): void {
    this.playing = true;

    const player =
      this.getPlayer();

    const format =
      audio.format
        .trim()
        .toLowerCase();

    const mimeType =
      format === "mp3"
        ? "audio/mpeg"
        : format === "ogg"
          ? "audio/ogg"
          : format === "webm"
            ? "audio/webm"
            : "audio/wav";

    player.pause();

    player.src =
      `data:${mimeType};base64,${audio.audio}`;

    player.load();

    player.onended =
      () => {
        this.playing = false;

        this.onFinished?.(
          audio,
        );
      };

    player.onerror =
      (error) => {
        this.playing = false;

        this.onError?.(
          audio,
          error,
        );
      };

    player
      .play()
      .catch((error) => {
        this.playing = false;

        this.onError?.(
          audio,
          error,
        );
      });
  }

  /* ---------------------------------------------------------------------- */

  stop(): void {
    if (!this.player) {
      this.playing = false;
      return;
    }

    this.player.pause();

    this.player.currentTime = 0;

    this.playing = false;
  }

  /* ---------------------------------------------------------------------- */

  destroy(): void {
    this.stop();

    if (this.player) {
      this.player.src = "";

      this.player = null;
    }
  }

  /* ---------------------------------------------------------------------- */

  isPlaying(): boolean {
    return this.playing;
  }
}