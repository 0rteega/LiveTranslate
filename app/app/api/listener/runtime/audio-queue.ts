/*
|--------------------------------------------------------------------------
| Listener Audio Queue
|--------------------------------------------------------------------------
|
| FIFO queue for audio chunks.
|
| This class contains no playback logic.
|
*/

import type {
  QueuedAudio,
} from "../types/audio";

export class ListenerAudioQueue {
  private readonly queue:
    QueuedAudio[] = [];

  enqueue(
    audio: QueuedAudio,
  ): void {
    this.queue.push(audio);
  }

  dequeue():
    QueuedAudio | undefined {
    return this.queue.shift();
  }

  peek():
    QueuedAudio | undefined {
    return this.queue[0];
  }

  clear(): void {
    this.queue.length = 0;
  }

  isEmpty(): boolean {
    return this.queue.length === 0;
  }

  length(): number {
    return this.queue.length;
  }

  items():
    readonly QueuedAudio[] {
    return this.queue;
  }
}