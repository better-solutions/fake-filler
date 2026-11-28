import { PREFECTURES } from '../src/shared/prefectures';
import { trackFormState } from './form-state';

function fill(name: string, options: readonly (readonly [value: string, text: string])[]): void {
  const select = document.querySelector(`select[name="${name}"]`);
  if (!(select instanceof HTMLSelectElement)) return;
  select.append(new Option('--', ''));
  for (const [value, text] of options) select.append(new Option(text, value));
}

const range = (from: number, to: number): number[] =>
  Array.from({ length: to - from + 1 }, (_, i) => from + i);

// Short names (東京, 大阪, 北海道) whose values are zero-padded JIS codes.
fill(
  'pref',
  PREFECTURES.map((p) => [
    String(p.code).padStart(2, '0'),
    p.kanji === '北海道' ? p.kanji : p.kanji.slice(0, -1),
  ]),
);
fill(
  'birth_y',
  range(1940, 2010).map((y) => [String(y), String(y)]),
);
fill(
  'birth_m',
  range(1, 12).map((m) => [String(m).padStart(2, '0'), String(m)]),
);
fill(
  'birth_d',
  range(1, 31).map((d) => [String(d).padStart(2, '0'), String(d)]),
);

trackFormState('apply');
