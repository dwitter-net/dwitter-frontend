import React, { useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { DraftsPanel } from './DraftsPanel';

const DEFAULT = 'default code';
const AUTOSAVE = 'dwitter:draft:current';

// A stand-in for the create page: a plain textarea as the editor
const Editor = () => {
  const [code, setCode] = useState(DEFAULT);
  return (
    <>
      <textarea
        aria-label="editor"
        value={code}
        onChange={(e) => setCode(e.target.value)}
      />
      <DraftsPanel code={code} defaultCode={DEFAULT} onLoad={setCode} />
    </>
  );
};

const editor = () => screen.getByLabelText('editor') as HTMLTextAreaElement;
const type = (code: string) =>
  fireEvent.change(editor(), { target: { value: code } });
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const stored = (key: string) => JSON.parse(localStorage.getItem(key)!);

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

test('the starting code is not autosaved, and going back to it clears the autosave', () => {
  render(<Editor />);
  wait(1000);
  expect(localStorage.getItem(AUTOSAVE)).toBeNull();

  type('something');
  wait(600);
  type(DEFAULT);
  wait(600);
  expect(localStorage.getItem(AUTOSAVE)).toBeNull();
});

test('an autosave from an earlier visit is offered, not loaded by itself', () => {
  localStorage.setItem(AUTOSAVE, JSON.stringify({ code: 'old work', savedAt: 1 }));
  render(<Editor />);

  expect(editor().value).toBe(DEFAULT);
  expect(screen.queryByText(/Unsaved draft from/)).not.toBeNull();

  fireEvent.click(screen.getByText('Restore'));
  expect(editor().value).toBe('old work');
  expect(screen.queryByText(/Unsaved draft from/)).toBeNull();
  // Restoring is not typing: the stored autosave stays as it was
  wait(600);
  expect(stored(AUTOSAVE).savedAt).toBe(1);
});
