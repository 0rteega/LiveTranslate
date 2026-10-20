import { websocketFetch } from "@/lib/websocket/transport";
/*
|--------------------------------------------------------------------------
| Listener Audio Player
|--------------------------------------------------------------------------
|
| Web Audio playback with:
|
| - direct 1.0x playback under normal queue conditions
| - pitch-preserving SoundTouch catch-up at 1.25x
| - browser-only lazy SoundTouch loading
| - iOS-safe AudioContext unlock
| - local console diagnostics
| - temporary remote diagnostics through /api/listener/log
|
*/

import type {
  QueuedAudio,
} from "../types/audio";

/* -------------------------------------------------------------------------- */
/* Playback                                                                   */
/* -------------------------------------------------------------------------- */

const NORMAL_PLAYBACK_RATE =
  1.0;

const CATCH_UP_PLAYBACK_RATE =
  1.25;

const QUEUE_BUILDING_THRESHOLD =
  2;

/* -------------------------------------------------------------------------- */
/* SoundTouch                                                                 */
/* -------------------------------------------------------------------------- */

const SOUNDTOUCH_PROCESSOR_URL =
  "/soundtouch-processor.js";

type SoundTouchNodeInstance =
  AudioWorkletNode & {
    playbackRate: AudioParam;
    pitch: AudioParam;
    pitchSemitones: AudioParam;
    readonly metrics?: unknown;
  };

type SoundTouchNodeConstructor =
  new (
    options: {
      context: AudioContext;
    },
  ) => SoundTouchNodeInstance;

type SoundTouchModule = {
  SoundTouchNode:
    SoundTouchNodeConstructor & {
      register(
        context: AudioContext,
        processorUrl: string,
      ): Promise<void>;
    };
};

/* -------------------------------------------------------------------------- */
/* Diagnostics                                                                */
/* -------------------------------------------------------------------------- */

const AUDIO_DIAGNOSTICS_ENABLED =
  true;

/*
|--------------------------------------------------------------------------
| TEMPORARY
|--------------------------------------------------------------------------
|
| Keep this true while diagnosing iOS.
|
| Once the iOS problem is understood, we can turn this off/remove it.
|
*/

const REMOTE_AUDIO_DIAGNOSTICS_ENABLED =
  true;

type PlaybackDiagnostics = {
  playbackId: number;

  requestedAtMs: number;

  decodeStartedAtMs:
    number | null;

  decodeFinishedAtMs:
    number | null;

  playbackStartedAtMs:
    number | null;

  requestedPlaybackRate:
    number;

  queuedItemsWaiting:
    number;

  encodedAudioCharacters:
    number;

  audioDurationSeconds:
    number | null;

  cancelled:
    boolean;
};

/* -------------------------------------------------------------------------- */
/* Player                                                                     */
/* -------------------------------------------------------------------------- */

export class ListenerAudioPlayer {
  private audioContext:
    AudioContext | null =
    null;

  private currentSource:
    AudioBufferSourceNode | null =
    null;

  private currentSoundTouchNode:
    SoundTouchNodeInstance | null =
    null;

  private playing =
    false;

  private playbackRate =
    NORMAL_PLAYBACK_RATE;

  private playbackId =
    0;

  private playbackGeneration =
    0;

  /* ---------------------------------------------------------------------- */
  /* SoundTouch                                                             */
  /* ---------------------------------------------------------------------- */

  private soundTouchRegistered =
    false;

  private soundTouchRegistrationPromise:
    Promise<void> | null =
    null;

  private soundTouchConstructor:
    SoundTouchModule["SoundTouchNode"] | null =
    null;

  /* ---------------------------------------------------------------------- */
  /* Diagnostics                                                            */
  /* ---------------------------------------------------------------------- */

  private diagnostics:
    PlaybackDiagnostics | null =
    null;

  /* ---------------------------------------------------------------------- */
  /* Callbacks                                                              */
  /* ---------------------------------------------------------------------- */

  onFinished?: (
    audio: QueuedAudio,
  ) => void;

  onError?: (
    audio: QueuedAudio,
    error: unknown,
  ) => void;

  /* ---------------------------------------------------------------------- */
  /* Time                                                                   */
  /* ---------------------------------------------------------------------- */

  private now(): number {
    return performance.now();
  }

  /* ---------------------------------------------------------------------- */
  /* Session ID                                                             */
  /* ---------------------------------------------------------------------- */

  private getSessionId():
    string | undefined {
    if (
      typeof window ===
      "undefined"
    ) {
      return undefined;
    }

    const match =
      window.location.pathname.match(
        /^\/join\/([^/?#]+)/,
      );

    return match?.[1]
      ? decodeURIComponent(
          match[1],
        )
      : undefined;
  }

  /* ---------------------------------------------------------------------- */
  /* Remote Diagnostic                                                      */
  /* ---------------------------------------------------------------------- */

  private sendRemoteDiagnostic(
    event: string,
    data: Record<
      string,
      unknown
    >,
  ): void {
    if (
      !REMOTE_AUDIO_DIAGNOSTICS_ENABLED ||
      typeof window ===
        "undefined"
    ) {
      return;
    }

    /*
    |--------------------------------------------------------------------------
    | Fire-and-forget only.
    |--------------------------------------------------------------------------
    |
    | Diagnostics must NEVER delay or interrupt audio playback.
    |
    */

    try {
      void websocketFetch(
        "/api/listener/log",
        {
          method:
            "POST",

          headers: {
            "Content-Type":
              "application/json",
          },

          body:
            JSON.stringify({
              timestamp:
                new Date()
                  .toISOString(),

              sessionId:
                this.getSessionId(),

              event:
                `audio:${event}`,

              data,
            }),

          keepalive:
            true,
        },
      ).catch(
        () => {
          /*
          | Ignore diagnostic transport errors.
          */
        },
      );
    } catch {
      /*
      | Logging must never affect playback.
      */
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Diagnostic Logger                                                      */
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

    const payload = {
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

      documentVisibility:
        typeof document !==
        "undefined"
          ? document
              .visibilityState
          : null,

      documentHasFocus:
        typeof document !==
        "undefined"
          ? document.hasFocus()
          : null,

      userAgent:
        typeof navigator !==
        "undefined"
          ? navigator.userAgent
          : null,

      wallClockMs:
        Math.round(
          this.now(),
        ),

      ...extra,
    };

    console.info(
      "[Listener Audio Diagnostic]",
      payload,
    );

    this.sendRemoteDiagnostic(
      event,
      payload,
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Audio Context                                                          */
  /* ---------------------------------------------------------------------- */

  private getAudioContext():
    AudioContext {
    if (
      typeof window ===
      "undefined"
    ) {
      throw new Error(
        "AudioContext is only available in the browser.",
      );
    }

    if (!this.audioContext) {
      this.audioContext =
        new AudioContext({
          latencyHint:
            "interactive",
        });

      this.logDiagnostic(
        "audio_context_created",
        {
          state:
            this.audioContext
              .state,

          sampleRate:
            this.audioContext
              .sampleRate,
        },
      );

      /*
      |--------------------------------------------------------------------------
      | Extra iOS diagnostic
      |--------------------------------------------------------------------------
      */

      this.audioContext
        .addEventListener(
          "statechange",
          () => {
            this.logDiagnostic(
              "audio_context_state_changed",
              {
                state:
                  this.audioContext
                    ?.state ??
                  null,
              },
            );
          },
        );
    }

    return this.audioContext;
  }

  /* ---------------------------------------------------------------------- */
  /* Lazy SoundTouch                                                        */
  /* ---------------------------------------------------------------------- */

  private async ensureSoundTouchRegistered(
    context: AudioContext,
  ): Promise<
    SoundTouchModule["SoundTouchNode"]
  > {
    if (
      typeof window ===
      "undefined"
    ) {
      throw new Error(
        "SoundTouch is only available in the browser.",
      );
    }

    if (
      this.soundTouchRegistered &&
      this.soundTouchConstructor
    ) {
      return this
        .soundTouchConstructor;
    }

    if (
      this
        .soundTouchRegistrationPromise
    ) {
      await this
        .soundTouchRegistrationPromise;

      if (
        !this.soundTouchConstructor
      ) {
        throw new Error(
          "SoundTouch registration completed without a constructor.",
        );
      }

      return this
        .soundTouchConstructor;
    }

    this.logDiagnostic(
      "soundtouch_lazy_load_requested",
      {
        processorUrl:
          SOUNDTOUCH_PROCESSOR_URL,
      },
    );

    this.soundTouchRegistrationPromise =
      (async () => {
        const module =
          (await import(
            "@soundtouchjs/audio-worklet"
          )) as SoundTouchModule;

        this.soundTouchConstructor =
          module.SoundTouchNode;

        this.logDiagnostic(
          "soundtouch_module_loaded",
          {
            processorUrl:
              SOUNDTOUCH_PROCESSOR_URL,
          },
        );

        await module
          .SoundTouchNode
          .register(
            context,
            SOUNDTOUCH_PROCESSOR_URL,
          );

        this.soundTouchRegistered =
          true;

        this.logDiagnostic(
          "soundtouch_registered",
          {
            processorUrl:
              SOUNDTOUCH_PROCESSOR_URL,
          },
        );
      })();

    try {
      await this
        .soundTouchRegistrationPromise;
    } catch (error) {
      this.soundTouchRegistered =
        false;

      this.soundTouchConstructor =
        null;

      this.logDiagnostic(
        "soundtouch_registration_failed",
        {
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

    if (
      !this.soundTouchConstructor
    ) {
      throw new Error(
        "SoundTouch constructor unavailable after registration.",
      );
    }

    return this
      .soundTouchConstructor;
  }

  /* ---------------------------------------------------------------------- */
  /* SoundTouch Cleanup                                                     */
  /* ---------------------------------------------------------------------- */

  private disconnectSoundTouch():
    void {
    const node =
      this.currentSoundTouchNode;

    this.currentSoundTouchNode =
      null;

    if (!node) {
      return;
    }

    try {
      node.disconnect();
    } catch {
      /*
      | Already disconnected.
      */
    }
  }

  /* ---------------------------------------------------------------------- */
  /* Base64                                                                 */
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

async unlock():
  Promise<boolean> {
  try {
    if (
      typeof window ===
      "undefined"
    ) {
      return false;
    }

    /*
    |--------------------------------------------------------------------------
    | iOS Audio Session
    |--------------------------------------------------------------------------
    |
    | Safari/WebKit may treat Web Audio as ambient audio, which can be muted
    | by the iPhone silent switch.
    |
    | When supported, force media-style playback so listener audio continues
    | to play even when the device is in Silent Mode.
    |
    */

    if (
      typeof navigator !==
        "undefined" &&
      "audioSession" in
        navigator
    ) {
      try {
        (
          navigator as Navigator & {
            audioSession?: {
              type: string;
            };
          }
        ).audioSession!.type =
          "playback";

        this.logDiagnostic(
          "audio_session_playback_requested",
          {
            audioSessionType:
              (
                navigator as Navigator & {
                  audioSession?: {
                    type: string;
                  };
                }
              ).audioSession
                ?.type ??
              null,
          },
        );
      } catch (error) {
        this.logDiagnostic(
          "audio_session_playback_failed",
          {
            error:
              error instanceof Error
                ? error.message
                : String(error),
          },
        );
      }
    }

    const context =
      this.getAudioContext();

      this.logDiagnostic(
        "audio_context_unlock_requested",
        {
          stateBefore:
            context.state,

          userActivationActive:
            typeof navigator !==
              "undefined" &&
            "userActivation" in
              navigator
              ? navigator
                  .userActivation
                  ?.isActive ??
                null
              : null,

          userActivationHasBeenActive:
            typeof navigator !==
              "undefined" &&
            "userActivation" in
              navigator
              ? navigator
                  .userActivation
                  ?.hasBeenActive ??
                null
              : null,
        },
      );

      if (
        context.state ===
        "suspended"
      ) {
        const resumeStarted =
          this.now();

        await context.resume();

        this.logDiagnostic(
          "audio_context_unlock_resume_finished",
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

      /*
      |--------------------------------------------------------------------------
      | IMPORTANT
      |--------------------------------------------------------------------------
      |
      | Do NOT touch SoundTouch here.
      |
      | Keep iOS unlock directly tied to the user's gesture.
      |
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
        "audio_context_unlock_silent_source_started",
        {
          contextState:
            context.state,

          contextCurrentTime:
            Number(
              context.currentTime
                .toFixed(3),
            ),
        },
      );

      /*
      |--------------------------------------------------------------------------
      | Give the browser one task before recording the final state.
      |--------------------------------------------------------------------------
      */

      await Promise.resolve();

      const unlocked =
        context.state ===
        "running";

      this.logDiagnostic(
        "audio_context_unlocked",
        {
          stateAfter:
            context.state,

          unlocked,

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

          soundTouchDeferred:
            true,
        },
      );

      return unlocked;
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
  /* Rate                                                                   */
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
    if (
      typeof window ===
      "undefined"
    ) {
      return;
    }

    this.playbackGeneration +=
      1;

    const generation =
      this.playbackGeneration;

    this.stopCurrentSource(
      false,
    );

    const queueDepth =
      Math.max(
        0,
        Math.floor(
          queuedItemsWaiting,
        ),
      );

    this.playbackRate =
      this.getPlaybackRate(
        queueDepth,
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
          queueDepth,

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
      | Context state immediately before playback
      |--------------------------------------------------------------------------
      */

      this.logDiagnostic(
        "playback_context_checked",
        {
          contextState:
            context.state,

          contextCurrentTime:
            Number(
              context.currentTime
                .toFixed(3),
            ),
        },
      );

      /*
      |--------------------------------------------------------------------------
      | Resume if needed
      |--------------------------------------------------------------------------
      */

      if (
        context.state ===
        "suspended"
      ) {
        const resumeStarted =
          this.now();

        this.logDiagnostic(
          "audio_context_resume_requested",
          {
            stateBefore:
              context.state,
          },
        );

        await context.resume();

        this.logDiagnostic(
          "audio_context_resumed",
          {
            resumeMs:
              Math.round(
                this.now() -
                resumeStarted,
              ),

            stateAfter:
              context.state,
          },
        );
      }

      /*
      |--------------------------------------------------------------------------
      | Base64
      |--------------------------------------------------------------------------
      */

      const conversionStarted =
        this.now();

      const arrayBuffer =
        this.base64ToArrayBuffer(
          audio.audio,
        );

      this.logDiagnostic(
        "base64_decoded",
        {
          byteLength:
            arrayBuffer.byteLength,

          base64DecodeMs:
            Math.round(
              this.now() -
              conversionStarted,
            ),
        },
      );

      /*
      |--------------------------------------------------------------------------
      | Decode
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

            reason:
              "obsolete-generation",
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
      | Decide Playback Graph
      |--------------------------------------------------------------------------
      */

      const requestedPlaybackRate =
        diagnostics
          .requestedPlaybackRate;

      const catchUpRequested =
        requestedPlaybackRate >
        NORMAL_PLAYBACK_RATE;

      let actualPlaybackRate =
        requestedPlaybackRate;

      let useSoundTouch =
        false;

      let SoundTouchNodeClass:
        SoundTouchModule["SoundTouchNode"] | null =
        null;

      if (catchUpRequested) {
        try {
          SoundTouchNodeClass =
            await this
              .ensureSoundTouchRegistered(
                context,
              );

          if (
            generation !==
            this.playbackGeneration
          ) {
            diagnostics.cancelled =
              true;

            this.logDiagnostic(
              "soundtouch_setup_discarded",
              {
                reason:
                  "obsolete-generation",
              },
            );

            return;
          }

          useSoundTouch =
            true;
        } catch (error) {
          actualPlaybackRate =
            NORMAL_PLAYBACK_RATE;

          useSoundTouch =
            false;

          this.playbackRate =
            NORMAL_PLAYBACK_RATE;

          this.logDiagnostic(
            "soundtouch_fallback_to_direct",
            {
              requestedPlaybackRate,

              fallbackPlaybackRate:
                NORMAL_PLAYBACK_RATE,

              error:
                error instanceof Error
                  ? error.message
                  : String(error),
            },
          );
        }
      }

      /*
      |--------------------------------------------------------------------------
      | Source
      |--------------------------------------------------------------------------
      */

      const source =
        context
          .createBufferSource();

      source.buffer =
        audioBuffer;

      source.playbackRate.value =
        actualPlaybackRate;

      let playbackGraph:
        | "source-direct-to-destination"
        | "source-soundtouch-destination";

      if (
        useSoundTouch &&
        SoundTouchNodeClass
      ) {
        const soundTouchNode =
          new SoundTouchNodeClass({
            context,
          });

        soundTouchNode
          .playbackRate
          .value =
          actualPlaybackRate;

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
          actualPlaybackRate
        ) *
        1000;

      /*
      |--------------------------------------------------------------------------
      | End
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
            renderWallMs >
              0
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

              requestedPlaybackRate,

              actualPlaybackRate,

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
                  context.currentTime
                    .toFixed(3),
                ),

              contextState:
                context.state,
            },
          );

          try {
            source.disconnect();
          } catch {
            /*
            | Already disconnected.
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
      | Start
      |--------------------------------------------------------------------------
      */

      diagnostics
        .playbackStartedAtMs =
        this.now();

      this.logDiagnostic(
        "playback_start_requested",
        {
          durationSeconds:
            Number(
              audioBuffer
                .duration
                .toFixed(3),
            ),

          requestedPlaybackRate,

          actualPlaybackRate,

          expectedPlaybackMs:
            Math.round(
              expectedPlaybackMs,
            ),

          playbackGraph,

          soundTouchUsed:
            useSoundTouch,

          contextStateBeforeStart:
            context.state,

          contextCurrentTimeBeforeStart:
            Number(
              context.currentTime
                .toFixed(3),
            ),
        },
      );

      source.start();

      this.logDiagnostic(
        "playback_started",
        {
          requestedPlaybackRate,

          actualPlaybackRate,

          playbackGraph,

          soundTouchUsed:
            useSoundTouch,

          contextStateAfterStart:
            context.state,

          contextCurrentTimeAfterStart:
            Number(
              context.currentTime
                .toFixed(3),
            ),
        },
      );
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
  /* Stop                                                                   */
  /* ---------------------------------------------------------------------- */

  private stopCurrentSource(
    invalidateGeneration =
      true,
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
        | Already stopped.
        */
      }

      try {
        source.disconnect();
      } catch {
        /*
        | Already disconnected.
        */
      }
    }

    this.disconnectSoundTouch();

    this.playing =
      false;
  }

  stop(): void {
    this.logDiagnostic(
      "player_stop_requested",
    );

    this.stopCurrentSource(
      true,
    );
  }

  /* ---------------------------------------------------------------------- */
  /* Destroy                                                                */
  /* ---------------------------------------------------------------------- */

  destroy(): void {
    this.logDiagnostic(
      "player_destroy_requested",
    );

    this.stop();

    const context =
      this.audioContext;

    this.audioContext =
      null;

    this.soundTouchRegistered =
      false;

    this.soundTouchRegistrationPromise =
      null;

    this.soundTouchConstructor =
      null;

    this.diagnostics =
      null;

    if (context) {
      void context
        .close()
        .catch(
          () => {
            /*
            | Ignore shutdown errors.
            */
          },
        );
    }
  }

  /* ---------------------------------------------------------------------- */
  /* State                                                                  */
  /* ---------------------------------------------------------------------- */

  isPlaying(): boolean {
    return this.playing;
  }

  getPlaybackRateValue():
    number {
    return this.playbackRate;
  }
}