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

beforeEach(() => {
  localStorage.clear();
  window.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  } as any;
  window.matchMedia = (() => ({ matches: false })) as any;
  window.scrollTo = (() => {}) as any;
  vi.mocked(api.getDweets)
    .mockReset()
    .mockResolvedValue({
      next: null,
      previous: null,
      count: 2,
      results: [dweet(7), dweet(8)],
    });
});

afterEach(cleanup);

test('keys typed in a text field do not move between dweets', async () => {
  window.history.pushState({}, '', '/search?q=rect');
  render(<App />);
  await waitFor(() =>
    expect(document.querySelector('[data-dweet-id]')).not.toBeNull()
  );
  const marked = () => document.querySelectorAll('.current-dweet').length;

  const box = screen.getByLabelText('Search dweets');
  box.focus();
  fireEvent.keyDown(box, { key: 'j' });
  expect(marked()).toBe(0);

  fireEvent.keyDown(document.body, { key: 'j', ctrlKey: true });
  expect(marked()).toBe(0);

  fireEvent.keyDown(document.body, { key: 'j' });
  expect(marked()).toBe(1);
});
