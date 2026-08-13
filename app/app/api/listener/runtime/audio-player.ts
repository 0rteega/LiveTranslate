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
| • Adjust playback speed from queue pressure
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
/* Playback Rate                                                              */
/* -------------------------------------------------------------------------- */

const NORMAL_PLAYBACK_RATE = 1.0;
const CATCH_UP_PLAYBACK_RATE = 1.25;

const QUEUE_BUILDING_THRESHOLD = 2;

/* -------------------------------------------------------------------------- */
/* Listener Audio Player                                                      */
/* -------------------------------------------------------------------------- */

export class ListenerAudioPlayer {
  private player:
    HTMLAudioElement | null =
    null;

  private playing =
    false;

  private playbackRate =
    NORMAL_PLAYBACK_RATE;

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

  async unlock(): Promise<boolean> {
    const player =
      this.getPlayer();

    player.pause();

    player.muted =
      true;

    player.src =
      "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

    player.load();

    const playAttempt =
      player
        .play()
        .then(() => true)
        .catch(() => false);

    const timeout =
      new Promise<boolean>(
        (resolve) => {
          window.setTimeout(
            () => resolve(false),
            750,
          );
        },
      );

    const unlocked =
      await Promise.race([
        playAttempt,
        timeout,
      ]);

    player.pause();

    player.currentTime = 0;

    player.src = "";

    player.load();

    player.muted =
      false;

    this.playing = false;

    return unlocked;
  }

  /* ---------------------------------------------------------------------- */

  private getPlaybackRate(
    queuedItemsWaiting: number,
  ): number {
    if (
      queuedItemsWaiting >=
      QUEUE_BUILDING_THRESHOLD
    ) {
      return CATCH_UP_PLAYBACK_RATE;
    }

    return NORMAL_PLAYBACK_RATE;
  }

  /* ---------------------------------------------------------------------- */

  play(
    audio: QueuedAudio,
    queuedItemsWaiting = 0,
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

    const normalizedQueueDepth =
      Math.max(
        0,
        Math.floor(
          queuedItemsWaiting,
        ),
      );

    this.playbackRate =
      this.getPlaybackRate(
        normalizedQueueDepth,
      );

    player.pause();

    player.src =
      `data:${mimeType};base64,${audio.audio}`;

    player.load();

    player.playbackRate =
      this.playbackRate;

    player.defaultPlaybackRate =
      this.playbackRate;

    player.preservesPitch =
      true;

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

  /* ---------------------------------------------------------------------- */

  getPlaybackRateValue(): number {
    return this.playbackRate;
  }
}