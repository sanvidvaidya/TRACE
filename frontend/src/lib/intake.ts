import { FILES, MAX_SECONDS } from './media';
import { looksLikeMeeting } from './meeting';
import { detectKind } from './parsers';

export type Use = 'plain' | 'heard' | 'write' | 'plan';
export type Kind = 'photo' | 'sound' | 'document' | 'text';

/** What a file is, by its type, or by its ending where the device gives no type. */
export function kindOf(file: { name: string; type: string }): Kind | null {
  const ending = file.name.split('.').pop()!.toLowerCase();
  if (/^image\//.test(file.type)) return 'photo';
  if (/^(?:audio|video)\//.test(file.type) || /^(?:mp3|m4a|wav|ogg|opus|aac|mp4|mov|webm)$/.test(ending)) return 'sound';
  if (Object.hasOwn(FILES, file.type) || Object.values(FILES).includes(ending)) return 'document';
  return /^(?:txt|md|vtt|srt|ya?ml|json|tf)$/.test(ending) ? 'text' : null;
}

/** The tool that fits a text best. The person still chooses. */
export function bestUse(text: string): Use {
  if (looksLikeMeeting(text)) return 'heard';
  return detectKind(text) === 'requirements' ? 'plain' : 'plan';
}

/** Sound as a WAV file of 16,000 samples a second, in 16 bits. */
export function toWav(channels: Float32Array[], most: number): Blob {
  const length = Math.min(channels[0].length, most * 16_000);
  const out = new DataView(new ArrayBuffer(44 + length * 2));
  const word = (at: number, s: string) => [...s].forEach((c, i) => out.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); out.setUint32(4, 36 + length * 2, true); word(8, 'WAVEfmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true);
  out.setUint32(24, 16_000, true); out.setUint32(28, 32_000, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true);
  word(36, 'data'); out.setUint32(40, length * 2, true);
  for (let i = 0; i < length; i++) {
    let sum = 0;
    for (const c of channels) sum += c[i];
    out.setInt16(44 + i * 2, Math.max(-1, Math.min(1, sum / channels.length)) * 32_767, true);
  }
  return new Blob([out.buffer as ArrayBuffer], { type: 'audio/wav' });
}

async function send(path: string, body: Blob, type: string): Promise<string> {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': type }, body }).catch(() => { throw new Error('Could not reach the AI. Check your connection and try again.'); });
  const answer = await res.json().catch(() => null);
  if (!res.ok || !answer) throw new Error(answer?.error || 'The AI is not available right now.');
  return answer.text;
}

export const requestFile = (file: File) => {
  const ending = file.name.split('.').pop()!.toLowerCase();
  return send('/api/file', file, Object.hasOwn(FILES, file.type) ? file.type : Object.entries(FILES).find(([, e]) => e === ending)![0]);
};

/** Opening a recording takes the room of its whole length, so an hour is the most a phone can hold. */
const isLong = (file: File) => new Promise<boolean>((done) => {
  const player = new Audio(URL.createObjectURL(file));
  const end = (long: boolean) => { URL.revokeObjectURL(player.src); done(long); };
  player.onloadedmetadata = () => end(Number.isFinite(player.duration) && player.duration > 3600);
  player.onerror = () => end(false);
});

/** The words in a recording, and how many minutes were left out. Only the sound is sent, never the picture of a video. */
export async function requestSound(file: File, voices: 'one' | 'many'): Promise<{ text: string; heard: number; of: number }> {
  if (await isLong(file)) throw new Error('That recording is over an hour long. Cut out the part that matters, or use the transcript from your meeting app.');
  const sound = await new OfflineAudioContext(1, 1, 16_000).decodeAudioData(await file.arrayBuffer())
    .catch(() => { throw new Error('This browser cannot open that recording. Try an MP3, M4A, WAV or MP4 file.'); });
  const channels = Array.from({ length: sound.numberOfChannels }, (_, i) => sound.getChannelData(i));
  const text = await send(`/api/listen?voices=${voices}`, toWav(channels, MAX_SECONDS[voices]), 'audio/wav');
  return { text, heard: Math.min(sound.duration, MAX_SECONDS[voices]), of: sound.duration };
}
