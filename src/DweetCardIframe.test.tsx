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

let setVisible: (visible: boolean) => void = () => {};
let observed = false;

// Vitest runs without globals, so the rendered components are removed by hand
afterEach(cleanup);

beforeAll(() => {
  // Not implemented by jsdom. This one reports the dweet as visible at once,
  // so the iframe is shown, and lets a test scroll it out of view.
  window.IntersectionObserver = class {
    callback: (entries: any[]) => void;
    constructor(callback: (entries: any[]) => void) {
      this.callback = callback;
    }
    observe() {
      // The card makes a new observer whenever the visibility changes
      const isFirst = !observed;
      observed = true;
      setVisible = (visible) => this.callback([{ isIntersecting: visible }]);
      if (isFirst) {
        setVisible(true);
      }
    }
    disconnect() {}
  } as any;
});

function renderCard() {
  observed = false;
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

test('the iframe stays while recording, also when scrolled out of view', () => {
  const { container } = renderCard();

  fireEvent.click(screen.getByText('record GIF'));
  act(() => setVisible(false));
  expect(container.querySelector('iframe')).not.toBeNull();
});

test('the iframe is removed when scrolled out of view', () => {
  const { container } = renderCard();

  act(() => setVisible(false));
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
