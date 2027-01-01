// On Android, react-native-svg replaces the alpha of a stop's color with
// stopOpacity. A see-through color there is drawn solid on a phone and looks
// right on the web, so keep transparency in stopOpacity.
import { readdirSync, readFileSync, statSync } from 'fs';
import { join } from 'path';

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === '__tests__' ? [] : files(path);
    return name.endsWith('.tsx') ? [path] : [];
  });

const SEE_THROUGH = /^(withAlpha\(|["'`](rgba|transparent))/;

/** The stop colors of a file that are see-through, directly or through a const. */
function seeThrough(source: string): string[] {
  return [...source.matchAll(/stopColor=\{?([^\s}]+)/g)]
    .map(([, color]) => color)
    .filter((color) => {
      const value = new RegExp(`const ${color.replace(/\W/g, '\\$&')} = ([^;]+);`).exec(source)?.[1];
      return SEE_THROUGH.test(value ?? color);
    });
}

it('keeps transparency out of gradient stop colors', () => {
  expect(seeThrough("const shine = withAlpha(colors.ink, 0.12);\n<Stop stopColor={shine} />")).toEqual(['shine']);
  const wrong = files(join(__dirname, '..', '..')).flatMap((path) =>
    seeThrough(readFileSync(path, 'utf8')).map((color) => `${path}: ${color}`),
  );
  expect(wrong).toEqual([]);
});
