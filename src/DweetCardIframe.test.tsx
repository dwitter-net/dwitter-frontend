import React from 'react';
import { afterEach, beforeAll, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Context, themes } from './Context';
import { DweetCard } from './DweetCard';
import { Dweet } from './api';

const EMBED_ORIGIN = new URL(import.meta.env.REACT_APP_API_EMBED_BASE_URL)
  .origin;

const dweet: Dweet = {
  id: 7,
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
};

// How many screen heights the dweet is from the screen. 0 is on the screen.
let scrollTo: (distance: number) => void = () => {};
let observers: { callback: (entries: any[]) => void; margin: number }[] = [];

// Vitest runs without globals, so the rendered components are removed by hand
afterEach(cleanup);

beforeAll(() => {
  // Not implemented by jsdom. This one starts with the dweet on the screen,
  // so the iframe is shown, and lets a test scroll it away.
  window.IntersectionObserver = class {
    observer: (typeof observers)[0];
    constructor(callback: (entries: any[]) => void, options: any) {
      // A margin of 100% reaches one screen height beyond the screen
      const margin = parseFloat(options.rootMargin) / 100;
      this.observer = { callback, margin };
    }
    observe() {
      observers.push(this.observer);
      this.observer.callback([{ isIntersecting: true, intersectionRatio: 1 }]);
    }
    disconnect() {
      observers = observers.filter((observer) => observer !== this.observer);
    }
  } as any;
  scrollTo = (distance) =>
    observers.forEach(({ callback, margin }) => {
      const isIntersecting = distance <= margin;
      callback([{ isIntersecting, intersectionRatio: isIntersecting ? 1 : 0 }]);
    });
});

function renderCard() {
  const result = render(
    <MemoryRouter>
      <Context.Provider
        value={[
          { user: null, requireLogin: async () => 0, theme: themes.light },
          () => 0,
        ]}
      >
        <DweetCard dweet={dweet} />
      </Context.Provider>
    </MemoryRouter>
  );
  const iframe = result.container.querySelector('iframe')!;
  const postMessage = vi.fn();
  Object.defineProperty(iframe, 'contentWindow', {
    value: { postMessage },
  });
  return { ...result, iframe, postMessage };
}

const recordItem = () => screen.getByText('record GIF') as HTMLButtonElement;

test('record and FPS are in the menu, not in the row of links', () => {
  renderCard();
  expect(screen.getByText('record GIF').closest('.dropdown-menu')).not.toBeNull();
  expect(screen.getByText('show FPS').closest('.dropdown-menu')).not.toBeNull();
  expect(screen.queryByText('stop recording')).toBeNull();
});

function messageFromIframe(iframe: HTMLIFrameElement, data: any, origin: string) {
  act(() => {
    window.dispatchEvent(
      new MessageEvent('message', {
        data,
        origin,
        source: iframe.contentWindow as any,
      })
    );
  });
}

test('the iframe may download the recorded GIF', () => {
  const { iframe } = renderCard();
  expect(iframe.getAttribute('sandbox')).toContain('allow-downloads');
});

test('record starts, stops and finishes a GIF recording', () => {
  const { iframe, postMessage } = renderCard();

  fireEvent.click(screen.getByText('record GIF'));
  expect(postMessage).toHaveBeenLastCalledWith(
    { msg: 'startGifRecord', dweetId: '7', username: 'other' },
    EMBED_ORIGIN
  );

  // While recording, the menu entry is off and a stop button is shown
  expect(recordItem().disabled).toBe(true);
  expect(screen.getByText('stop recording').style.color).toBe('var(--red)');
  fireEvent.click(screen.getByText('stop recording'));
  expect(postMessage).toHaveBeenLastCalledWith('stopGifRecord', EMBED_ORIGIN);
  expect(screen.getByText('processing…').style.color).toBe('');

  // A message from somewhere else changes nothing
  messageFromIframe(iframe, { msg: 'finished' }, 'https://example.com');
  expect(screen.queryByText('processing…')).not.toBeNull();

  messageFromIframe(iframe, { msg: 'finished', dweetId: '7' }, EMBED_ORIGIN);
  expect(screen.queryByText('processing…')).toBeNull();
  expect(recordItem().disabled).toBe(false);
});

test('clicking while the GIF is processing cancels it', () => {
  const { postMessage } = renderCard();

  fireEvent.click(screen.getByText('record GIF'));
  fireEvent.click(screen.getByText('stop recording'));
  fireEvent.click(screen.getByText('processing…'));

  expect(postMessage).toHaveBeenLastCalledWith(
    'abortGifProcessing',
    EMBED_ORIGIN
  );
  expect(screen.queryByText('processing…')).toBeNull();
  expect(recordItem().disabled).toBe(false);
});

test('the iframe stays while recording, also when scrolled far away', () => {
  const { container } = renderCard();

  fireEvent.click(screen.getByText('record GIF'));
  act(() => scrollTo(5));
  expect(container.querySelector('iframe')).not.toBeNull();
});

test('a dweet is paused out of view and removed far away', () => {
  const { container, iframe, postMessage } = renderCard();
  fireEvent.load(iframe);

  // Scrolled past: still the same iframe, so it can continue later
  act(() => scrollTo(2));
  expect(container.querySelector('iframe')).toBe(iframe);
  expect(postMessage).toHaveBeenLastCalledWith('pause', EMBED_ORIGIN);

  act(() => scrollTo(0));
  expect(postMessage).toHaveBeenLastCalledWith('play', EMBED_ORIGIN);

  act(() => scrollTo(5));
  expect(container.querySelector('iframe')).toBeNull();
});

test('show FPS toggles the stats in the iframe', () => {
  const { iframe, postMessage } = renderCard();

  fireEvent.click(screen.getByText('show FPS'));
  expect(postMessage).toHaveBeenLastCalledWith('showStats', EMBED_ORIGIN);

  // A reloaded iframe is told again
  postMessage.mockClear();
  fireEvent.load(iframe);
  expect(postMessage).toHaveBeenLastCalledWith('showStats', EMBED_ORIGIN);

  fireEvent.click(screen.getByText('hide FPS'));
  expect(postMessage).toHaveBeenLastCalledWith('hideStats', EMBED_ORIGIN);
});
