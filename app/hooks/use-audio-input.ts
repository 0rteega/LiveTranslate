'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export function useAudioInput(sessionId?: string) {
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState('');
  const [monitoring, setMonitoring] = useState(false);
  const [busy, setBusy] = useState(false);
  const [levelDb, setLevelDb] = useState(-60);
  const [peak, setPeak] = useState(0);
  const [error, setError] = useState('');
  const stream = useRef<MediaStream | null>(null);
  const context = useRef<AudioContext | null>(null);
  const frame = useRef(0);
  const generation = useRef(0);

  const stop = useCallback(() => {
    generation.current += 1;
    cancelAnimationFrame(frame.current);
    stream.current?.getTracks().forEach(track => track.stop());
    stream.current = null;
    void context.current?.close();
    context.current = null;
    setMonitoring(false);
    setBusy(false);
    setLevelDb(-60);
    setPeak(0);
  }, []);

  const refresh = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    const available = await navigator.mediaDevices.enumerateDevices();
    setDevices(available.filter(device => device.kind === 'audioinput'));
  }, []);

  const start = useCallback(async (selected = deviceId): Promise<MediaStream> => {
    stop();
    const requestGeneration = generation.current;
    setBusy(true);
    setError('');
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('Audio input requires a secure browser connection (HTTPS or localhost).');
      const audio = await navigator.mediaDevices.getUserMedia({ audio: {
        ...(selected ? { deviceId: { exact: selected } } : {}),
        echoCancellation: true, noiseSuppression: true, autoGainControl: true,
        sampleRate: 48000, channelCount: 1,
      } });
      if (generation.current !== requestGeneration) {
        audio.getTracks().forEach(track => track.stop());
        throw new Error('Audio input selection was cancelled.');
      }
      stream.current = audio;
      audio.getAudioTracks()[0].addEventListener('ended', () => {
        if (stream.current !== audio) return;
        stop();
        setError('Audio input disconnected. Select an available audio source.');
      });
      const audioContext = new AudioContext();
      context.current = audioContext;
      await audioContext.resume();
      if (generation.current !== requestGeneration) throw new Error('Audio input selection was cancelled.');
      const source = audioContext.createMediaStreamSource(audio);
      const analyser = audioContext.createAnalyser();
      analyser.fftSize = 2048;
      source.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      let previous = 0;
      const update = (time: number) => {
        if (generation.current !== requestGeneration) return;
        if (time - previous > 100) {
          analyser.getFloatTimeDomainData(samples);
          let sum = 0, maximum = 0;
          for (const sample of samples) { sum += sample * sample; maximum = Math.max(maximum, Math.abs(sample)); }
          setLevelDb(Math.max(-60, 20 * Math.log10(Math.max(0.000001, Math.sqrt(sum / samples.length)))));
          setPeak(maximum);
          previous = time;
        }
        frame.current = requestAnimationFrame(update);
      };
      frame.current = requestAnimationFrame(update);
      setMonitoring(true);
      await refresh();
      return audio;
    } catch (cause) {
      if (generation.current === requestGeneration) {
        stop();
        setError(cause instanceof Error ? cause.message : 'Unable to access audio input.');
      }
      throw cause;
    } finally {
      if (generation.current === requestGeneration) setBusy(false);
    }
  }, [deviceId, refresh, stop]);

  const startRef = useRef(start);
  startRef.current = start;

  useEffect(() => {
    setDeviceId('');
    setError('');
    if (sessionId) void startRef.current('').catch(() => {});
    else stop();
    void refresh().catch(() => setError('Unable to list audio inputs.'));
    const changed = () => { void refresh().catch(() => setError('Unable to refresh audio inputs.')); };
    navigator.mediaDevices?.addEventListener('devicechange', changed);
    // Browsers may suspend Web Audio until the first user interaction.
    const resume = () => { if (context.current?.state === 'suspended') void context.current.resume().catch(() => {}); };
    document.addEventListener('pointerdown', resume);
    document.addEventListener('keydown', resume);
    return () => {
      navigator.mediaDevices?.removeEventListener('devicechange', changed);
      document.removeEventListener('pointerdown', resume);
      document.removeEventListener('keydown', resume);
      stop();
    };
  }, [sessionId, refresh, stop]);

  return { devices, deviceId, setDeviceId, monitoring, busy, levelDb, peak, error, start, stop, stream };
}
