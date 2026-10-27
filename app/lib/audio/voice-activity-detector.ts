export interface VADProfile {
  /**
   * Root-mean-square audio level required to treat the input as speech.
   * Expected range: 0.0 to 1.0.
   */
  threshold: number;

  /**
   * Amount of continuous silence required before the current utterance ends.
   */
  silenceTimeoutMs: number;

  /**
   * Audio retained before speech crosses the threshold so the beginning of
   * the first word is not clipped.
   */
  preSpeechBufferMs: number;

  /**
   * Minimum amount of detected speech required before an utterance is emitted.
   */
  minimumSpeechMs: number;

  /**
   * Maximum utterance duration. Long speech is split automatically so
   * transcription, translation, and TTS can continue with low latency.
   */
  maximumUtteranceMs: number;
}

export const DEFAULT_VAD_PROFILE: VADProfile = {
  threshold: 0.02,
  silenceTimeoutMs: 800,
  preSpeechBufferMs: 800,
  minimumSpeechMs: 300,
  maximumUtteranceMs: 5000,
};

export interface VoiceActivityDetectorOptions {
  profile?: Partial<VADProfile>;

  /**
   * Called whenever a complete, standalone WAV utterance is ready.
   */
  onUtterance: (
    audio: Blob,
    metadata: VADUtteranceMetadata,
  ) => void | Promise<void>;

  /**
   * Optional callback for live audio-level monitoring or future AI Console use.
   */
  onAudioLevel?: (level: number) => void;

  /** Optional diagnostics for emitted segments and minimum-speech discards. */
  onDiagnostic?: (value: VADUtteranceMetadata & {
    sequence: number; sampleCount: number; emitted: boolean;
  }) => void;

  /**
   * Optional callback for detector state changes.
   */
  onStateChange?: (state: VADState) => void;

  /**
   * Optional callback for detector or consumer errors.
   */
  onError?: (error: Error) => void;

  /**
   * Existing microphone stream. When omitted, the detector requests one.
   */
  stream?: MediaStream;

  /**
   * Web Audio processing buffer size.
   * Valid values are 256, 512, 1024, 2048, 4096, 8192, or 16384.
   */
  processorBufferSize?: number;
}

export interface VADUtteranceMetadata {
  reason: 'silence' | 'maximum-duration' | 'stopped';
  startedAt: number;
  endedAt: number;
  durationMs: number;
  speechDurationMs: number;
  peakLevel: number;
  averageLevel: number;
  mimeType: string;
  sampleRate: number;
}

export type VADState =
  | 'idle'
  | 'starting'
  | 'listening'
  | 'speaking'
  | 'stopping'
  | 'error';

interface PCMChunk {
  samples: Float32Array;
  capturedAt: number;
}

const DEFAULT_PROCESSOR_BUFFER_SIZE = 2048;
const VALID_PROCESSOR_BUFFER_SIZES = new Set([
  256,
  512,
  1024,
  2048,
  4096,
  8192,
  16384,
]);

/**
 * Browser-side voice activity detector.
 *
 * Audio is captured as raw PCM through the Web Audio API and each completed
 * utterance is encoded as an independent mono 16-bit WAV file. This is
 * deliberate: MediaRecorder timeslice fragments are not guaranteed to be
 * independently decodable WebM files when an utterance begins in the middle
 * of a continuous recording.
 */
export class VoiceActivityDetector {
  private profile: VADProfile;
  private readonly onUtterance: VoiceActivityDetectorOptions['onUtterance'];
  private readonly onAudioLevel?: VoiceActivityDetectorOptions['onAudioLevel'];
  private readonly onStateChange?: VoiceActivityDetectorOptions['onStateChange'];
  private readonly onError?: VoiceActivityDetectorOptions['onError'];
  private readonly suppliedStream?: MediaStream;
  private readonly processorBufferSize: number;

  private state: VADState = 'idle';
  private stream: MediaStream | null = null;
  private ownsStream = false;

  private audioContext: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private processorNode: ScriptProcessorNode | null = null;
  private silentGainNode: GainNode | null = null;

  private preSpeechChunks: PCMChunk[] = [];
  private preSpeechSampleCount = 0;

  private utteranceChunks: Float32Array[] = [];
  private utteranceSampleCount = 0;
  private detectedSpeechSampleCount = 0;

  private speechStartedAt: number | null = null;
  private lastSpeechAt: number | null = null;

  private levelSampleCount = 0;
  private levelTotal = 0;
  private peakLevel = 0;

  private stopping = false;
  private nextFrameAt: number | null = null;
  private continuationAt: number | null = null;
  private continuationLastSpeechAt: number | null = null;
  private isContinuation = false;
  private sequence = 0;
  private readonly onDiagnostic?: VoiceActivityDetectorOptions['onDiagnostic'];

  constructor(options: VoiceActivityDetectorOptions) {
    this.profile = this.validateProfile({
      ...DEFAULT_VAD_PROFILE,
      ...options.profile,
    });

    this.onUtterance = options.onUtterance;
    this.onDiagnostic = options.onDiagnostic;
    this.onAudioLevel = options.onAudioLevel;
    this.onStateChange = options.onStateChange;
    this.onError = options.onError;
    this.suppliedStream = options.stream;
    this.processorBufferSize =
      options.processorBufferSize ?? DEFAULT_PROCESSOR_BUFFER_SIZE;

    if (!VALID_PROCESSOR_BUFFER_SIZES.has(this.processorBufferSize)) {
      throw new Error(
        'processorBufferSize must be one of 256, 512, 1024, 2048, 4096, 8192, or 16384.',
      );
    }
  }

  public getState(): VADState {
    return this.state;
  }

  public getProfile(): VADProfile {
    return { ...this.profile };
  }

  /**
   * Enables a future runtime settings API or AI Console page to update the
   * detector without coupling this class to any UI.
   */
  public updateProfile(profile: Partial<VADProfile>): VADProfile {
    this.profile = this.validateProfile({
      ...this.profile,
      ...profile,
    });

    this.trimPreSpeechBuffer();
    return this.getProfile();
  }

  public async start(): Promise<void> {
    if (this.state !== 'idle') {
      throw new Error(
        `VoiceActivityDetector cannot start from state "${this.state}".`,
      );
    }

    this.setState('starting');

    try {
      if (this.suppliedStream) {
        this.stream = this.suppliedStream;
        this.ownsStream = false;
      } else {
        this.stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            sampleRate: 48000,
            channelCount: 1,
          },
        });
        this.ownsStream = true;
      }

      if (!this.stream.active) {
        throw new Error('The microphone stream is not active.');
      }

      this.audioContext = new AudioContext();
      await this.audioContext.resume();

      this.sourceNode = this.audioContext.createMediaStreamSource(this.stream);

      // ScriptProcessorNode is used here because it is still broadly supported
      // and gives us raw PCM without introducing an AudioWorklet build step.
      // It can later be replaced internally without changing this public API.
      this.processorNode = this.audioContext.createScriptProcessor(
        this.processorBufferSize,
        1,
        1,
      );

      this.silentGainNode = this.audioContext.createGain();
      this.silentGainNode.gain.value = 0;

      this.processorNode.onaudioprocess = (event: AudioProcessingEvent) => {
        if (this.stopping || this.state === 'idle' || this.state === 'error') {
          return;
        }

        const channelData = event.inputBuffer.getChannelData(0);
        const samples = new Float32Array(channelData.length);
        samples.set(channelData);

        this.processAudioFrame(samples, performance.now());
      };

      this.sourceNode.connect(this.processorNode);
      this.processorNode.connect(this.silentGainNode);
      this.silentGainNode.connect(this.audioContext.destination);

      this.resetDetectionState();
      this.setState('listening');
    } catch (error) {
      const normalizedError = this.normalizeError(error);
      await this.cleanup();
      this.setState('error');
      this.onError?.(normalizedError);
      throw normalizedError;
    }
  }

  public async stop(
    options: { emitCurrentUtterance?: boolean } = {},
  ): Promise<void> {
    if (this.state === 'idle' || this.state === 'stopping') return;

    this.stopping = true;
    this.setState('stopping');

    const emitCurrentUtterance = options.emitCurrentUtterance ?? true;

    if (
      emitCurrentUtterance &&
      this.speechStartedAt !== null &&
      this.utteranceSampleCount > 0
    ) {
      this.finalizeUtterance('stopped');
    } else {
      this.resetUtteranceState();
    }

    await this.cleanup();
    this.resetDetectionState();
    this.setState('idle');
  }

  private processAudioFrame(samples: Float32Array, now: number): void {
    // Use captured sample counts rather than callback scheduling intervals.
    const frameDurationMs = samples.length / this.getSampleRate() * 1000;
    now = (this.nextFrameAt ?? now - frameDurationMs) + frameDurationMs;
    this.nextFrameAt = now;
    if (this.continuationAt !== null) {
      this.speechStartedAt = this.continuationAt;
      this.lastSpeechAt = this.continuationLastSpeechAt;
      this.continuationAt = null;
      this.continuationLastSpeechAt = null;
      this.isContinuation = true;
      this.setState('speaking');
    }
    const level = this.calculateRms(samples);
    this.onAudioLevel?.(level);

    if (this.speechStartedAt === null) {
      this.addToPreSpeechBuffer(samples, now);

      if (level >= this.profile.threshold) {
        this.beginUtterance(now);
        this.detectedSpeechSampleCount += samples.length;
        this.lastSpeechAt = now;
        this.collectLevel(level);
      }

      return;
    }

    this.utteranceChunks.push(samples);
    this.utteranceSampleCount += samples.length;
    this.collectLevel(level);

    if (level >= this.profile.threshold) {
      this.detectedSpeechSampleCount += samples.length;
      this.lastSpeechAt = now;
    }

    const sampleRate = this.getSampleRate();
    const utteranceDurationMs =
      (this.utteranceSampleCount / sampleRate) * 1000;

    if (utteranceDurationMs >= this.profile.maximumUtteranceMs) {
      this.finalizeUtterance('maximum-duration');
      return;
    }

    if (
      this.lastSpeechAt !== null &&
      now - this.lastSpeechAt >= this.profile.silenceTimeoutMs
    ) {
      this.finalizeUtterance('silence');
    }
  }

  private beginUtterance(now: number): void {
    if (this.speechStartedAt !== null) return;

    const sampleRate = this.getSampleRate();
    const bufferedDurationMs =
      (this.preSpeechSampleCount / sampleRate) * 1000;

    this.speechStartedAt = now - bufferedDurationMs;
    this.lastSpeechAt = now;
    this.detectedSpeechSampleCount = 0;

    this.levelSampleCount = 0;
    this.levelTotal = 0;
    this.peakLevel = 0;

    this.utteranceChunks = this.preSpeechChunks.map((chunk) => chunk.samples);
    this.utteranceSampleCount = this.preSpeechSampleCount;

    this.preSpeechChunks = [];
    this.preSpeechSampleCount = 0;

    this.setState('speaking');
  }

  private addToPreSpeechBuffer(
    samples: Float32Array,
    capturedAt: number,
  ): void {
    this.preSpeechChunks.push({ samples, capturedAt });
    this.preSpeechSampleCount += samples.length;
    this.trimPreSpeechBuffer();
  }

  private trimPreSpeechBuffer(): void {
    const sampleRate = this.getSampleRate();
    const maximumSamples = Math.ceil(
      (this.profile.preSpeechBufferMs / 1000) * sampleRate,
    );

    while (
      this.preSpeechChunks.length > 0 &&
      this.preSpeechSampleCount > maximumSamples
    ) {
      const first = this.preSpeechChunks[0];

      if (
        this.preSpeechSampleCount - first.samples.length >= maximumSamples
      ) {
        this.preSpeechChunks.shift();
        this.preSpeechSampleCount -= first.samples.length;
        continue;
      }

      const excessSamples = this.preSpeechSampleCount - maximumSamples;
      if (excessSamples > 0) {
        first.samples = first.samples.slice(excessSamples);
        this.preSpeechSampleCount -= excessSamples;
      }

      break;
    }
  }

  private finalizeUtterance(
    reason: VADUtteranceMetadata['reason'],
  ): void {
    if (this.speechStartedAt === null || this.utteranceSampleCount === 0) {
      return;
    }

    const sampleRate = this.getSampleRate();
    const startedAt = this.speechStartedAt;
    const durationMs = (this.utteranceSampleCount / sampleRate) * 1000;
    const endedAt = startedAt + durationMs;
    const speechDurationMs =
      (this.detectedSpeechSampleCount / sampleRate) * 1000;

    const averageLevel =
      this.levelSampleCount > 0
        ? this.levelTotal / this.levelSampleCount
        : 0;

    const peakLevel = this.peakLevel;
    const chunks = this.utteranceChunks;
    const shouldEmit =
      speechDurationMs >= this.profile.minimumSpeechMs &&
      this.utteranceSampleCount > 0;

    const lastSpeechAt = this.lastSpeechAt;
    const emitted = shouldEmit || this.isContinuation;
    const sampleCount = this.utteranceSampleCount;
    this.resetUtteranceState();
    // Continue on the next frame without replaying audio or gating quiet tails.
    if (reason === 'maximum-duration' && emitted && !this.stopping) {
      this.continuationAt = endedAt;
      this.continuationLastSpeechAt = lastSpeechAt;
    }

    if (emitted) {
      const wavBlob = this.encodeWav(
        chunks,
        sampleRate,
      );

      const metadata: VADUtteranceMetadata = {
        reason,
        startedAt,
        endedAt,
        durationMs,
        speechDurationMs,
        peakLevel,
        averageLevel,
        mimeType: 'audio/wav',
        sampleRate,
      };

      try {
        const result = this.onUtterance(wavBlob, metadata);
        Promise.resolve(result).catch((error: unknown) => {
          this.reportError(this.normalizeError(error));
        });
      } catch (error) {
        this.reportError(this.normalizeError(error));
      }
    }

    this.onDiagnostic?.({
      reason, startedAt, endedAt, durationMs, speechDurationMs,
      peakLevel, averageLevel, mimeType: 'audio/wav', sampleRate,
      sequence: ++this.sequence, sampleCount, emitted,
    });
    if (!this.stopping && this.state !== 'error' && this.continuationAt === null) {
      this.setState('listening');
    }
  }

  private encodeWav(
    chunks: Float32Array[],
    sampleRate: number,
  ): Blob {
    const totalSamples = chunks.reduce(
      (total, chunk) => total + chunk.length,
      0,
    );

    const bytesPerSample = 2;
    const channelCount = 1;
    const dataSize = totalSamples * bytesPerSample;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    this.writeAscii(view, 0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    this.writeAscii(view, 8, 'WAVE');
    this.writeAscii(view, 12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channelCount, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(
      28,
      sampleRate * channelCount * bytesPerSample,
      true,
    );
    view.setUint16(32, channelCount * bytesPerSample, true);
    view.setUint16(34, bytesPerSample * 8, true);
    this.writeAscii(view, 36, 'data');
    view.setUint32(40, dataSize, true);

    let offset = 44;

    for (const chunk of chunks) {
      for (let index = 0; index < chunk.length; index += 1) {
        const clamped = Math.max(-1, Math.min(1, chunk[index]));
        const pcmValue =
          clamped < 0
            ? Math.round(clamped * 0x8000)
            : Math.round(clamped * 0x7fff);

        view.setInt16(offset, pcmValue, true);
        offset += bytesPerSample;
      }
    }

    return new Blob([buffer], { type: 'audio/wav' });
  }

  private writeAscii(
    view: DataView,
    offset: number,
    value: string,
  ): void {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index));
    }
  }

  private calculateRms(samples: Float32Array): number {
    let sumSquares = 0;

    for (let index = 0; index < samples.length; index += 1) {
      sumSquares += samples[index] * samples[index];
    }

    return Math.sqrt(sumSquares / samples.length);
  }

  private collectLevel(level: number): void {
    this.levelSampleCount += 1;
    this.levelTotal += level;
    this.peakLevel = Math.max(this.peakLevel, level);
  }

  private resetDetectionState(): void {
    this.preSpeechChunks = [];
    this.preSpeechSampleCount = 0;
    this.stopping = false;
    this.nextFrameAt = null;
    this.sequence = 0;
    this.resetUtteranceState();
  }

  private resetUtteranceState(): void {
    this.continuationAt = null;
    this.continuationLastSpeechAt = null;
    this.isContinuation = false;
    this.utteranceChunks = [];
    this.utteranceSampleCount = 0;
    this.detectedSpeechSampleCount = 0;

    this.speechStartedAt = null;
    this.lastSpeechAt = null;

    this.levelSampleCount = 0;
    this.levelTotal = 0;
    this.peakLevel = 0;
  }

  private async cleanup(): Promise<void> {
    if (this.processorNode) {
      this.processorNode.onaudioprocess = null;

      try {
        this.processorNode.disconnect();
      } catch {
        // The node may already be disconnected.
      }
    }

    try {
      this.sourceNode?.disconnect();
    } catch {
      // The node may already be disconnected.
    }

    try {
      this.silentGainNode?.disconnect();
    } catch {
      // The node may already be disconnected.
    }

    this.processorNode = null;
    this.sourceNode = null;
    this.silentGainNode = null;

    if (this.audioContext && this.audioContext.state !== 'closed') {
      await this.audioContext.close();
    }

    this.audioContext = null;

    if (this.ownsStream) {
      this.stream?.getTracks().forEach((track) => track.stop());
    }

    this.stream = null;
    this.ownsStream = false;
  }

  private getSampleRate(): number {
    return this.audioContext?.sampleRate ?? 48000;
  }

  private validateProfile(profile: VADProfile): VADProfile {
    if (
      !Number.isFinite(profile.threshold) ||
      profile.threshold <= 0 ||
      profile.threshold >= 1
    ) {
      throw new Error(
        'VAD threshold must be greater than 0 and less than 1.',
      );
    }

    const durationEntries: Array<[keyof VADProfile, number]> = [
      ['silenceTimeoutMs', profile.silenceTimeoutMs],
      ['preSpeechBufferMs', profile.preSpeechBufferMs],
      ['minimumSpeechMs', profile.minimumSpeechMs],
      ['maximumUtteranceMs', profile.maximumUtteranceMs],
    ];

    for (const [name, value] of durationEntries) {
      if (!Number.isFinite(value) || value < 0) {
        throw new Error(
          `${name} must be a non-negative finite number.`,
        );
      }
    }

    if (profile.minimumSpeechMs > profile.maximumUtteranceMs) {
      throw new Error(
        'minimumSpeechMs cannot exceed maximumUtteranceMs.',
      );
    }

    if (profile.silenceTimeoutMs > profile.maximumUtteranceMs) {
      throw new Error(
        'silenceTimeoutMs cannot exceed maximumUtteranceMs.',
      );
    }

    return { ...profile };
  }

  private setState(state: VADState): void {
    if (this.state === state) return;

    this.state = state;
    this.onStateChange?.(state);
  }

  private reportError(error: Error): void {
    this.onError?.(error);
  }

  private normalizeError(error: unknown): Error {
    if (error instanceof Error) return error;
    return new Error(String(error));
  }
}