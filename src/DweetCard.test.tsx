import React from 'react';
import { beforeAll, expect, test, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Context, themes } from './Context';
import { DweetCard } from './DweetCard';
import * as api from './api';

vi.mock('./api', async (original) => ({
  ...(await original<typeof import('./api')>()),
  addComment: vi.fn(),
  deleteComment: vi.fn(),
}));

const me = { id: 1, username: 'me', avatar: '', email: '', is_staff: false };
const other = { id: 2, username: 'other', avatar: '' };

const comment = (id: number, text: string, author = me) => ({
  id,
  text,
  author,
  posted: '2020-01-01T00:00:00Z',
  reply_to: 7,
  deleted: false,
});

const dweet = (comments: api.DweetComment[]): api.Dweet => ({
  id: 7,
  deleted: false,
  code: 'x.fillRect(0,0,9,9)',
  posted: '2020-01-01T00:00:00Z',
  author: other,
  link: '',
  awesome_count: 0,
  has_user_awesomed: false,
  remix_of: null,
  comments,
  remixes: [],
});

beforeAll(() => {
  // Not implemented by jsdom
  window.IntersectionObserver = class {
    observe() {}
    disconnect() {}
  } as any;
  window.confirm = () => true;
});

async function postComment(text: string) {
  const form = screen.getByText('Comment').closest('form')!;
  const input = form.querySelector('input[type=text]')!;
  fireEvent.change(input, { target: { value: text } });
  fireEvent.submit(form);
  await waitFor(() => expect((input as HTMLInputElement).value).toBe(''));
}

test('a comment posted after deleting another one shows up', async () => {
  const first = comment(1, 'from someone else', other as any);
  vi.mocked(api.addComment)
    .mockResolvedValueOnce(dweet([first, comment(2, 'my first comment')]))
    .mockResolvedValueOnce(dweet([first, comment(3, 'my second comment')]));
  vi.mocked(api.deleteComment).mockResolvedValue(undefined as any);

  render(
    <MemoryRouter>
      <Context.Provider
        value={[
          { user: me as any, requireLogin: async () => 0, theme: themes.light },
          () => 0,
        ]}
      >
        <DweetCard dweet={dweet([first])} />
      </Context.Provider>
    </MemoryRouter>
  );

  await postComment('my first comment');
  expect(screen.queryByText('my first comment')).not.toBeNull();

  // Only my own comment has a delete link
  fireEvent.click(screen.getByText('delete'));
  await waitFor(() =>
    expect(screen.queryByText('my first comment')).toBeNull()
  );

  await postComment('my second comment');
  expect(screen.queryByText('from someone else')).not.toBeNull();
  expect(screen.queryByText('my second comment')).not.toBeNull();
});
