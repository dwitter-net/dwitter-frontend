import React from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import * as api from './api';

vi.mock('./api', async (original) => ({
  ...(await original<typeof import('./api')>()),
  getDweets: vi.fn(),
  takeOverDjangoSession: vi.fn().mockResolvedValue(null),
}));

const dweet = (id: number): api.Dweet => ({
  id,
  deleted: false,
  code: 'x.fillRect(0,0,9,9)',
  posted: '2020-01-01T00:00:00Z',
  author: { id: 2, username: 'other', avatar: '' },
  link: '',
  awesome_count: 0,
  has_user_awesomed: false,
  remix_of: null,
  comments: [],
  remixes: [],
});

const results = (dweets: api.Dweet[]) => ({
  next: null,
  previous: null,
  count: dweets.length,
  results: dweets,
});

beforeEach(() => {
  localStorage.clear();
  window.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  } as any;
  window.matchMedia = (() => ({ matches: false })) as any;
  vi.mocked(api.getDweets).mockReset().mockResolvedValue(results([]));
});

afterEach(cleanup);

function open(path: string) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

const box = () => screen.getByLabelText('Search dweets') as HTMLInputElement;
// order_by, hashtag, username, page, period, awesomed_by, search
const lastRequest = () => vi.mocked(api.getDweets).mock.calls.at(-1)!;

test('a new search does not keep the results of the previous one', async () => {
  vi.mocked(api.getDweets).mockResolvedValueOnce(results([dweet(7)]));
  open('/search?q=first');
  await waitFor(() =>
    expect(document.querySelector('a[href="/d/7"]')).not.toBeNull()
  );

  fireEvent.change(box(), { target: { value: 'second' } });
  fireEvent.submit(box().closest('form')!);

  await waitFor(() => expect(lastRequest()[6]).toBe('second'));
  await waitFor(() =>
    expect(screen.queryByText('No dweets found.')).not.toBeNull()
  );
  expect(document.querySelector('a[href="/d/7"]')).toBeNull();
});
