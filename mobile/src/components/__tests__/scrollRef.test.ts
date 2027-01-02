// An Animated.ScrollView with scrollViewOffset crashes on Android when its ref
// is a plain useRef (Reanimated calls ref.getTag()). Jest and the web build use
// other code and do not notice, so this reads the source.

import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';

const SRC = join(__dirname, '..', '..');

it('gives every scroll view that reports its offset a Reanimated ref', () => {
  const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx') && !f.includes('__tests__'));
  let checked = 0;
  for (const file of files) {
    const source = readFileSync(join(SRC, file), 'utf8');
    for (const [tag] of source.matchAll(/<Animated\.ScrollView[^]*?scrollViewOffset=/g)) {
      checked += 1;
      const ref = /\sref=\{(\w+)\}/.exec(tag)?.[1];
      if (ref) expect(`${file}: ${source}`).toMatch(new RegExp(`const ${ref} = useAnimatedRef`));
    }
  }
  expect(checked).toBeGreaterThan(0);
});
