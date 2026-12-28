import { expect, test } from 'vitest';
import { hashtagBeforeCaret } from './HashtagInput';

// The same rules as the backend's add_hashtags, which decides what gets tagged
test('finds the hashtag that is being typed', () => {
  expect(hashtagBeforeCaret('nice #Fra', 9)).toBe('fra');
  expect(hashtagBeforeCaret('nice #fractal demo', 9)).toBe('fra');
  expect(hashtagBeforeCaret('nice #fra demo', 14)).toBe(null);
  expect(hashtagBeforeCaret('#1st', 4)).toBe(null);
  expect(hashtagBeforeCaret('https://example.com/#top', 24)).toBe(null);
});
