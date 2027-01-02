jest.mock('react-native-reanimated', () => ({}));

// eslint-disable-next-line import/first
import { blurSupported, tooSlow } from '../useDockBlur';

it('blurs from Android 12', () => {
  expect(blurSupported('android', 30)).toBe(false);
  expect(blurSupported('android', 31)).toBe(true);
  expect(blurSupported('web', 0)).toBe(false);
});

it('calls a phone slow under about 45 frames per second', () => {
  expect(tooSlow(120 * 16.7, 120)).toBe(false);
  expect(tooSlow(120 * 33.3, 120)).toBe(true);
  expect(tooSlow(0, 0)).toBe(false);
});
