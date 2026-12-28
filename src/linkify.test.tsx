import React from 'react';
import { expect, test } from 'vitest';
import { render } from '@testing-library/react';
import Linkify from 'react-linkify';
import './linkify';

function links(text: string) {
  const { container } = render(<Linkify>{text}</Linkify>);
  return Array.from(container.querySelectorAll('a')).map((a) => [
    a.textContent,
    a.getAttribute('href'),
  ]);
}

test('dweet, user and hashtag references become internal links', () => {
  expect(links('see d/123 by u/alice #tag and c/456')).toEqual([
    ['d/123', '/d/123'],
    ['u/alice', '/u/alice'],
    ['#tag', '/h/tag/top'],
    ['c/456', '/c/456'],
  ]);
});

test('urls become links and code is left alone', () => {
  expect(links('https://example.com/a?b=c and www.dwitter.net')).toEqual([
    ['https://example.com/a?b=c', 'https://example.com/a?b=c'],
    ['www.dwitter.net', 'http://www.dwitter.net'],
  ]);
  expect(links('for(i=9;i--;)x.arc(i/2,3,1,0,7)')).toEqual([]);
});

test('references glued to the link before them are links too', () => {
  expect(links('#one#two')).toEqual([
    ['#one', '/h/one/top'],
    ['#two', '/h/two/top'],
  ]);
  expect(links('u/alice#tag')).toEqual([
    ['u/alice', '/u/alice'],
    ['#tag', '/h/tag/top'],
  ]);
  expect(links('text#tag')).toEqual([]);
});

test('a username is linked in full', () => {
  expect(links('hi u/bell-tester and u/a.b+c@d. Bye')).toEqual([
    ['u/bell-tester', '/u/bell-tester'],
    ['u/a.b+c@d', '/u/a.b+c@d'],
  ]);
});
