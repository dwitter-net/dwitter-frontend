import React from 'react';
import { afterEach, beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import App from './App';
import * as api from './api';

vi.mock('./api', async (original) => ({
  ...(await original<typeof import('./api')>()),
  getDweets: vi.fn(),
  getStats: vi.fn(),
  takeOverDjangoSession: vi.fn(),
}));

const me = { id: 1, username: 'me', avatar: '', email: '', is_staff: false };

// Vitest runs without globals, so the rendered components are removed by hand
afterEach(cleanup);

beforeAll(() => {
  window.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  } as any;
  window.matchMedia = (() => ({ matches: false })) as any;
});

beforeEach(() => {
  localStorage.clear();
  vi.mocked(api.getDweets).mockReset().mockResolvedValue({
    next: null,
    previous: null,
    count: 0,
    results: [],
  });
  vi.mocked(api.getStats).mockResolvedValue({ dweet_count: 0, awesome_count: 0 });
  vi.mocked(api.takeOverDjangoSession).mockReset().mockResolvedValue(null);
});

function open(path: string) {
  window.history.pushState({}, '', path);
  return render(<App />);
}

const sortLink = (href: string) =>
  document.querySelector<HTMLAnchorElement>(`a[href="${href}"]`)!;

// order_by, hashtag, username, page, period, awesomed_by
const lastFeedRequest = () => vi.mocked(api.getDweets).mock.calls.at(-1)!;

test('an unknown address shows "page not found", not a feed', async () => {
  open('/no/such/page');
  expect(screen.queryByText('Page not found')).not.toBeNull();
  expect(api.getDweets).not.toHaveBeenCalled();
});

test('the front page and /hot show the hot feed', async () => {
  open('/hot');
  await waitFor(() => expect(api.getDweets).toHaveBeenCalled());
  expect(lastFeedRequest()[0]).toBe('-hotness');
  expect(screen.queryByText('Page not found')).toBeNull();
});

test('/top goes to the top dweets of the month', async () => {
  open('/top');
  await waitFor(() => expect(api.getDweets).toHaveBeenCalled());
  expect(window.location.pathname).toBe('/top/month');
  expect(lastFeedRequest()[0]).toBe('-awesome_count');
  expect(lastFeedRequest()[4]).toBe('month');
});

test('a user page shows their newest dweets first', async () => {
  open('/u/someone');
  await waitFor(() => expect(api.getDweets).toHaveBeenCalled());
  expect(lastFeedRequest().slice(0, 3)).toEqual(['-posted', '', 'someone']);
  expect(sortLink('/u/someone/new').style.fontWeight).toBe('bold');
  expect(sortLink('/u/someone/hot').style.fontWeight).toBe('');
});

test('a hashtag page shows the hot dweets first', async () => {
  open('/h/rocket');
  await waitFor(() => expect(api.getDweets).toHaveBeenCalled());
  expect(lastFeedRequest().slice(0, 3)).toEqual(['-hotness', 'rocket', '']);
  expect(sortLink('/h/rocket/hot').style.fontWeight).toBe('bold');
  expect(document.querySelector('a[href="/h/rocket/awesome"]')).toBeNull();
});

test('/u/name/awesome shows the dweets the user awesomed', async () => {
  open('/u/someone/awesome');
  await waitFor(() => expect(api.getDweets).toHaveBeenCalled());
  const [order_by, , username, , , awesomed_by] = lastFeedRequest();
  expect([order_by, username, awesomed_by]).toEqual(['-posted', '', 'someone']);
  expect(sortLink('/u/someone/awesome').style.fontWeight).toBe('bold');
});

test('settings are at /u/name/settings, and the old address goes there', async () => {
  localStorage.setItem('user', JSON.stringify(me));
  open('/me/settings');
  expect(window.location.pathname).toBe('/u/me/settings');
  expect(screen.queryByText('Color scheme')).not.toBeNull();
});

test("someone else's settings do not exist", async () => {
  localStorage.setItem('user', JSON.stringify(me));
  open('/u/other/settings');
  expect(screen.queryByText('Page not found')).not.toBeNull();
});

test('settings ask a logged out visitor to log in', async () => {
  open('/u/me/settings');
  expect(window.location.pathname).toBe('/accounts/login/');
});

test('a Django session logs the visitor in', async () => {
  vi.mocked(api.takeOverDjangoSession).mockResolvedValue(me);
  open('/about');
  expect(screen.queryByText('Log in')).not.toBeNull();
  await waitFor(() => expect(screen.queryByText('Log in')).toBeNull());
  expect(screen.queryByText('Awesomed dweets')).not.toBeNull();
});
