/*
|--------------------------------------------------------------------------
| Listener Audio Player — Web Audio + SoundTouch Catch-Up
|--------------------------------------------------------------------------
|
| Playback architecture:
|
| Normal playback (queue 0–1)
|
|   AudioBufferSourceNode @ 1.0x
|       ↓
|   AudioContext.destination
|
| Catch-up playback (queue >= 2)
|
|   AudioBufferSourceNode @ 1.25x
|       ↓
|   SoundTouchNode
|       playbackRate = 1.25
|       pitch = 1.0
|       ↓
|   AudioContext.destination
|
| SoundTouch is used ONLY during catch-up playback.
|
*/

import {
  SoundTouchNode,
} from "@soundtouchjs/audio-worklet";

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
/* SoundTouch                                                                 */
/* -------------------------------------------------------------------------- */

const SOUNDTOUCH_PROCESSOR_URL =
  "/soundtouch-processor.js";

/* -------------------------------------------------------------------------- */
/* Diagnostics                                                                */
/* -------------------------------------------------------------------------- */

const AUDIO_DIAGNOSTICS_ENABLED = true;

/* -------------------------------------------------------------------------- */
/* Diagnostic State                                                          */
/* -------------------------------------------------------------------------- */

type PlaybackDiagnostics = {
  playbackId: number;

  requestedAtMs: number;
  decodeStartedAtMs: number | null;
  decodeFinishedAtMs: number | null;
  playbackStartedAtMs: number | null;

  requestedPlaybackRate: number;
  queuedItemsWaiting: number;

  encodedAudioCharacters: number;

  audioDurationSeconds: number | null;

  cancelled: boolean;
};

/* -------------------------------------------------------------------------- */
/* Listener Audio Player                                                      */
/* -------------------------------------------------------------------------- */

export class ListenerAudioPlayer {
  private audioContext:
    AudioContext | null =
    null;

  private currentSource:
    AudioBufferSourceNode | null =
    null;

  private currentSoundTouchNode:
    SoundTouchNode | null =
    null;

  private playing =
    false;

  private playbackRate =
    NORMAL_PLAYBACK_RATE;

  private playbackId =
    0;

  /*
  |--------------------------------------------------------------------------
  | Playback Generation
  |--------------------------------------------------------------------------
  */

  private playbackGeneration =
    0;

  /*
  |--------------------------------------------------------------------------
  | SoundTouch Registration
  |--------------------------------------------------------------------------
  */

  private soundTouchRegistered =
    false;

  private soundTouchRegistrationPromise:
    Promise<void> | null =
    null;

  private diagnostics:
    PlaybackDiagnostics | null =
    null;

  onFinished?: (
    audio: QueuedAudio,
  ) => void;

  onError?: (
    audio: QueuedAudio,
    error: unknown,
  ) => void;

  /* ---------------------------------------------------------------------- */
  /* Timing                                                                 */
  /* ---------------------------------------------------------------------- */

  private now(): number {
    return performance.now();
  }

  /* ---------------------------------------------------------------------- */
  /* Audio Context                                                          */
  /* ---------------------------------------------------------------------- */

  private getAudioContext():
    AudioContext {
    if (!this.audioContext) {
      this.audioContext =
        new AudioContext({
          latencyHint:
            "interactive",
        });
    }

    return this.audioContext;
  }

  /* ---------------------------------------------------------------------- */
  /* Diagnostics                                                            */
  /* ---------------------------------------------------------------------- */

  private logDiagnostic(
    event: string,
    extra: Record<
      string,
      unknown
    > = {},
  ): void {
    if (
      !AUDIO_DIAGNOSTICS_ENABLED
    ) {
      return;
    }

    const diagnostics =
      this.diagnostics;

    console.info(
      "[Listener Audio Diagnostic]",
      {
        event,

        playbackEngine:
          "web-audio",

        playbackId:
          diagnostics
            ?.playbackId ??
          null,

        requestedPlaybackRate:
          diagnostics
            ?.requestedPlaybackRate ??
          this.playbackRate,

        queuedItemsWaiting:
          diagnostics
            ?.queuedItemsWaiting ??
          null,

        encodedAudioCharacters:
          diagnostics
            ?.encodedAudioCharacters ??
          null,

        audioDurationSeconds:
          diagnostics
            ?.audioDurationSeconds ??
          null,

        audioContextState:
          this.audioContext
            ?.state ??
          null,

        soundTouchRegistered:
          this.soundTouchRegistered,

        soundTouchActive:
          this.currentSoundTouchNode !==
          null,

        wallClockMs:
          Math.round(
            this.now(),
          ),

        ...extra,
      },
    );
  }

  /* ---------------------------------------------------------------------- */
  /* SoundTouch Registration                                                */
  /* ---------------------------------------------------------------------- */

  private async ensureSoundTouchRegistered(
    context: AudioContext,
  ): Promise<void> {
    if (
      this.soundTouchRegistered
    ) {
      return;
    }

    if (
      this
        .soundTouchRegistrationPromise
    ) {
      await this
        .soundTouchRegistrationPromise;

      return;
    }

    this.logDiagnostic(
      "soundtouch_registration_requested",
      {
        processorUrl:
          SOUNDTOUCH_PROCESSOR_URL,
      },
    );

    this.soundTouchRegistrationPromise =
      SoundTouchNode.register(
        context,
        SOUNDTOUCH_PROCESSOR_URL,
      );

    try {
      await this
        .soundTouchRegistrationPromise;

      this.soundTouchRegistered =
        true;

      this.logDiagnostic(
        "soundtouch_registered",
        {
          processorUrl:
            SOUNDTOUCH_PROCESSOR_URL,
        },
      );
    } catch (error) {
      this.logDiagnostic(
        "soundtouch_registration_failed",
        {
          processorUrl:
            SOUNDTOUCH_PROCESSOR_URL,

          error:
            error instanceof Error
              ? error.message
              : String(error),
        },
      );

      throw error;
    } finally {
      this.soundTouchRegistrationPromise =
        null;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* SoundTouch Cleanup                                                     */
  /* ---------------------------------------------------------------------- */

  private disconnectSoundTouch():
    void {
    const soundTouchNode =
      this.currentSoundTouchNode;

    this.currentSoundTouchNode =
      null;

    if (!soundTouchNode) {
      return;
    }

    try {
      soundTouchNode.disconnect();
    } catch {
      /*
      | Node may already be disconnected.
      */
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Base64 → ArrayBuffer                                                   */
  /* ---------------------------------------------------------------------- */

  private base64ToArrayBuffer(
    base64Audio: string,
  ): ArrayBuffer {
    const binary =
      window.atob(
        base64Audio,
      );

    const bytes =
      new Uint8Array(
        binary.length,
      );

    for (
      let index = 0;
      index <
      binary.length;
      index += 1
    ) {
      bytes[index] =
        binary.charCodeAt(
          index,
        );
    }

    return bytes.buffer;
  }

  /* ---------------------------------------------------------------------- */
  /* Unlock                                                                 */
  /* ---------------------------------------------------------------------- */

  async unlock(): Promise<boolean> {
    try {
      const context =
        this.getAudioContext();

      this.logDiagnostic(
        "audio_context_unlock_requested",
        {
          stateBefore:
            context.state,
        },
      );

      if (
        context.state ===
        "suspended"
      ) {
        await context.resume();
      }

      /*
      |--------------------------------------------------------------------------
      | Register SoundTouch
      |--------------------------------------------------------------------------
      */

      await this
        .ensureSoundTouchRegistered(
          context,
        );

      /*
      |--------------------------------------------------------------------------
      | Tiny silent buffer
      |--------------------------------------------------------------------------
      */

      const buffer =
        context.createBuffer(
          1,
          1,
          context.sampleRate,
        );

      const source =
        context
          .createBufferSource();

      source.buffer =
        buffer;

      source.connect(
        context.destination,
      );

      source.start();

      this.logDiagnostic(
        "audio_context_unlocked",
        {
          stateAfter:
            context.state,

          sampleRate:
            context.sampleRate,

          baseLatency:
            context.baseLatency,

          outputLatency:
            "outputLatency" in
            context
              ? context
                  .outputLatency
              : null,
        },
      );

      return (
        context.state ===
        "running"
      );
    } catch (error) {
      this.logDiagnostic(
        "audio_context_unlock_failed",
        {
          error:
            error instanceof Error
              ? error.message
              : String(error),
        },
      );

      return false;
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Playback Rate                                                          */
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
  /* Play                                                                   */
  /* ---------------------------------------------------------------------- */

  play(
    audio: QueuedAudio,
    queuedItemsWaiting = 0,
  ): void {
    this.playbackGeneration +=
      1;

    const generation =
      this.playbackGeneration;

    this.stopCurrentSource(
      false,
    );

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

    this.playbackId +=
      1;

    const diagnostics:
      PlaybackDiagnostics = {
        playbackId:
          this.playbackId,

        requestedAtMs:
          this.now(),

        decodeStartedAtMs:
          null,

        decodeFinishedAtMs:
          null,

        playbackStartedAtMs:
          null,

        requestedPlaybackRate:
          this.playbackRate,

        queuedItemsWaiting:
          normalizedQueueDepth,

        encodedAudioCharacters:
          audio.audio.length,

        audioDurationSeconds:
          null,

        cancelled:
          false,
      };

    this.diagnostics =
      diagnostics;

    this.playing =
      true;

    this.logDiagnostic(
      "play_requested",
      {
        format:
          audio.format,

        sourceType:
          "decoded-audio-buffer",
      },
    );

    void this.playDecodedAudio(
      audio,
      diagnostics,
      generation,
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Decode + Playback                                                      */
  /* ---------------------------------------------------------------------- */

  private async playDecodedAudio(
    audio: QueuedAudio,
    diagnostics:
      PlaybackDiagnostics,
    generation: number,
  ): Promise<void> {
    try {
      const context =
        this.getAudioContext();

      /*
      |--------------------------------------------------------------------------
      | Resume AudioContext
      |--------------------------------------------------------------------------
      */

      if (
        context.state ===
        "suspended"
      ) {
        const resumeStarted =
          this.now();

        await context.resume();

        this.logDiagnostic(
          "audio_context_resumed",
          {
            resumeMs:
              Math.round(
                this.now() -
                resumeStarted,
              ),

            state:
              context.state,
          },
        );
      }

      await this
        .ensureSoundTouchRegistered(
          context,
        );

      /*
      |--------------------------------------------------------------------------
      | Base64 Decode
      |--------------------------------------------------------------------------
      */

      const conversionStarted =
        this.now();

      const arrayBuffer =
        this.base64ToArrayBuffer(
          audio.audio,
        );

      const conversionMs =
        this.now() -
        conversionStarted;

      this.logDiagnostic(
        "base64_decoded",
        {
          byteLength:
            arrayBuffer.byteLength,

          base64DecodeMs:
            Math.round(
              conversionMs,
            ),
        },
      );

      /*
      |--------------------------------------------------------------------------
      | Decode WAV
      |--------------------------------------------------------------------------
      */

      diagnostics
        .decodeStartedAtMs =
        this.now();

      this.logDiagnostic(
        "decode_started",
        {
          byteLength:
            arrayBuffer.byteLength,
        },
      );

      const audioBuffer =
        await context
          .decodeAudioData(
            arrayBuffer,
          );

      diagnostics
        .decodeFinishedAtMs =
        this.now();

      const decodeMs =
        diagnostics
          .decodeFinishedAtMs -
        diagnostics
          .decodeStartedAtMs;

      diagnostics
        .audioDurationSeconds =
        audioBuffer.duration;

      /*
      |--------------------------------------------------------------------------
      | Ignore obsolete decode
      |--------------------------------------------------------------------------
      */

      if (
        generation !==
        this.playbackGeneration
      ) {
        diagnostics.cancelled =
          true;

        this.logDiagnostic(
          "decode_discarded",
          {
            decodeMs:
              Math.round(
                decodeMs,
              ),
          },
        );

        return;
      }

      this.logDiagnostic(
        "decode_finished",
        {
          decodeMs:
            Math.round(
              decodeMs,
            ),

          durationSeconds:
            Number(
              audioBuffer
                .duration
                .toFixed(3),
            ),

          sampleRate:
            audioBuffer.sampleRate,

          channels:
            audioBuffer
              .numberOfChannels,

          lengthFrames:
            audioBuffer.length,
        },
      );

      /*
      |--------------------------------------------------------------------------
      | Create Source
      |--------------------------------------------------------------------------
      */

      const source =
        context
          .createBufferSource();

      source.buffer =
        audioBuffer;

      source.playbackRate.value =
        this.playbackRate;

      /*
      |--------------------------------------------------------------------------
      | Select Playback Graph
      |--------------------------------------------------------------------------
      |
      | Normal:
      |
      | source → destination
      |
      | Catch-up:
      |
      | source @ 1.25
      |      ↓
      | SoundTouch
      |   playbackRate = 1.25
      |   pitch = 1.0
      |      ↓
      | destination
      |
      */

      const useSoundTouch =
        this.playbackRate >
        NORMAL_PLAYBACK_RATE;

      let playbackGraph:
        | "source-direct-to-destination"
        | "source-soundtouch-destination";

      if (useSoundTouch) {
        const soundTouchNode =
          new SoundTouchNode({
            context,
          });

        /*
        |--------------------------------------------------------------------------
        | Mirror source playback rate
        |--------------------------------------------------------------------------
        |
        | SoundTouch is told the source is running at 1.25x.
        |
        | It compensates for the pitch increase caused by the faster source.
        |
        */

        soundTouchNode
          .playbackRate
          .value =
          this.playbackRate;

        /*
        |--------------------------------------------------------------------------
        | Preserve Original Pitch
        |--------------------------------------------------------------------------
        */

        soundTouchNode
          .pitch
          .value =
          1.0;

        soundTouchNode
          .pitchSemitones
          .value =
          0;

        source.connect(
          soundTouchNode,
        );

        soundTouchNode.connect(
          context.destination,
        );

        this.currentSoundTouchNode =
          soundTouchNode;

        playbackGraph =
          "source-soundtouch-destination";

        this.logDiagnostic(
          "soundtouch_catchup_configured",
          {
            sourcePlaybackRate:
              source.playbackRate
                .value,

            soundTouchPlaybackRate:
              soundTouchNode
                .playbackRate
                .value,

            soundTouchPitch:
              soundTouchNode
                .pitch
                .value,

            soundTouchPitchSemitones:
              soundTouchNode
                .pitchSemitones
                .value,
          },
        );
      } else {
        source.connect(
          context.destination,
        );

        this.currentSoundTouchNode =
          null;

        playbackGraph =
          "source-direct-to-destination";
      }

      this.currentSource =
        source;

      const expectedPlaybackMs =
        (
          audioBuffer.duration /
          this.playbackRate
        ) *
        1000;

      /*
      |--------------------------------------------------------------------------
      | End Handler
      |--------------------------------------------------------------------------
      */

      source.onended =
        () => {
          if (
            generation !==
            this.playbackGeneration
          ) {
            return;
          }

          const endedAtMs =
            this.now();

          const playbackStartedAtMs =
            diagnostics
              .playbackStartedAtMs;

          const renderWallMs =
            playbackStartedAtMs !==
              null
              ? endedAtMs -
                playbackStartedAtMs
              : null;

          const totalWallMs =
            endedAtMs -
            diagnostics
              .requestedAtMs;

          const actualDecodeMs =
            diagnostics
                .decodeStartedAtMs !==
              null &&
            diagnostics
                .decodeFinishedAtMs !==
              null
              ? diagnostics
                  .decodeFinishedAtMs -
                diagnostics
                  .decodeStartedAtMs
              : null;

          const renderDelayMs =
            renderWallMs !==
              null
              ? renderWallMs -
                expectedPlaybackMs
              : null;

          const playbackEfficiency =
            renderWallMs !==
              null &&
            renderWallMs > 0
              ? Number(
                  (
                    expectedPlaybackMs /
                    renderWallMs
                  ).toFixed(
                    3,
                  ),
                )
              : null;

          const soundTouchMetrics =
            this
              .currentSoundTouchNode
              ?.metrics ??
            null;

          this.logDiagnostic(
            "playback_summary",
            {
              durationSeconds:
                Number(
                  audioBuffer
                    .duration
                    .toFixed(
                      3,
                    ),
                ),

              expectedPlaybackMs:
                Math.round(
                  expectedPlaybackMs,
                ),

              renderWallMs:
                renderWallMs !==
                  null
                  ? Math.round(
                      renderWallMs,
                    )
                  : null,

              renderDelayMs:
                renderDelayMs !==
                  null
                  ? Math.round(
                      renderDelayMs,
                    )
                  : null,

              decodeMs:
                actualDecodeMs !==
                  null
                  ? Math.round(
                      actualDecodeMs,
                    )
                  : null,

              totalWallMs:
                Math.round(
                  totalWallMs,
                ),

              playbackEfficiency,

              playbackGraph,

              soundTouchUsed:
                useSoundTouch,

              soundTouchMetrics,

              contextCurrentTime:
                Number(
                  context
                    .currentTime
                    .toFixed(
                      3,
                    ),
                ),

              contextState:
                context.state,
            },
          );

          /*
          |--------------------------------------------------------------------------
          | Cleanup
          |--------------------------------------------------------------------------
          */

          try {
            source.disconnect();
          } catch {
            /*
            | Source may already be disconnected.
            */
          }

          this.disconnectSoundTouch();

          this.currentSource =
            null;

          this.playing =
            false;

          this.onFinished?.(
            audio,
          );
        };

      /*
      |--------------------------------------------------------------------------
      | Start Playback
      |--------------------------------------------------------------------------
      */

      diagnostics
        .playbackStartedAtMs =
        this.now();

      this.logDiagnostic(
        "playback_started",
        {
          durationSeconds:
            Number(
              audioBuffer
                .duration
                .toFixed(
                  3,
                ),
            ),

          expectedPlaybackMs:
            Math.round(
              expectedPlaybackMs,
            ),

          playbackRate:
            this.playbackRate,

          playbackGraph,

          soundTouchUsed:
            useSoundTouch,

          contextCurrentTime:
            Number(
              context
                .currentTime
                .toFixed(
                  3,
                ),
            ),

          contextState:
            context.state,
        },
      );

      source.start();
    } catch (error) {
      if (
        generation !==
        this.playbackGeneration
      ) {
        return;
      }

      this.playing =
        false;

      this.currentSource =
        null;

      this.disconnectSoundTouch();

      this.logDiagnostic(
        "playback_error",
        {
          error:
            error instanceof Error
              ? error.message
              : String(error),
        },
      );

      this.onError?.(
        audio,
        error,
      );
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Stop Current Source                                                    */
  /* ---------------------------------------------------------------------- */

  private stopCurrentSource(
    invalidateGeneration = true,
  ): void {
    if (
      invalidateGeneration
    ) {
      this.playbackGeneration +=
        1;
    }

    const source =
      this.currentSource;

    this.currentSource =
      null;

    if (source) {
      source.onended =
        null;

      try {
        source.stop();
      } catch {
        /*
        | Source may already have ended.
        */
      }

      try {
        source.disconnect();
      } catch {
        /*
        | Ignore disconnect errors.
        */
      }
    }

    this.disconnectSoundTouch();

    this.playing =
      false;
  }

  /* ---------------------------------------------------------------------- */
  /* Stop                                                                   */
  /* ---------------------------------------------------------------------- */

  stop(): void {
    this.stopCurrentSource(
      true,
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Destroy                                                                */
  /* ---------------------------------------------------------------------- */

  destroy(): void {
    this.stop();

    const context =
      this.audioContext;

    this.audioContext =
      null;

    this.soundTouchRegistered =
      false;

    this.soundTouchRegistrationPromise =
      null;

    this.diagnostics =
      null;

    if (context) {
      void context
        .close()
        .catch(() => {
          /*
          | Ignore shutdown errors.
          */
        });
    }
  }

  /* ---------------------------------------------------------------------- */
  /* State                                                                  */
  /* ---------------------------------------------------------------------- */

  isPlaying(): boolean {
    return this.playing;
  }

  /* ---------------------------------------------------------------------- */

  getPlaybackRateValue(): number {
    return this.playbackRate;
  }
}