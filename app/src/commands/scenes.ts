import type { Io, Tone } from '../terminal/types';

export type SceneStep =
  | { type: 'clear' }
  | { type: 'print'; text: string; tone?: Tone; speed?: 'normal' | 'slow' }
  | { type: 'wait'; prompt: string; pattern: RegExp; retry?: string }
  | { type: 'sleep'; durationMs: number }
  | { type: 'tone'; frequency: number; durationMs: number };

export async function runScene(io: Io, steps: readonly SceneStep[]): Promise<void> {
  for (const step of steps) {
    if (step.type === 'clear') {
      io.clear();
    } else if (step.type === 'print') {
      if (step.speed === 'slow') {
        for (const character of step.text) {
          io.write(character, step.tone);
          await io.sleep(18);
        }
        io.writeln();
      } else {
        io.writeln(step.text, step.tone);
      }
    } else if (step.type === 'wait') {
      await waitFor(io, step.prompt, step.pattern, step.retry);
    } else if (step.type === 'sleep') {
      await io.sleep(step.durationMs);
    } else {
      await io.playTone(step.frequency, step.durationMs);
    }
  }
}

export async function waitFor(
  io: Io,
  prompt: string,
  pattern: RegExp,
  retry = 'That response was not recognized.',
): Promise<string> {
  for (;;) {
    const answer = (await io.readLine({ prompt })).trim();
    pattern.lastIndex = 0;
    if (pattern.test(answer)) return answer;
    io.error(retry);
  }
}

export async function holdUntilInterrupted(io: Io): Promise<never> {
  for (;;) await io.sleep(60_000);
}
