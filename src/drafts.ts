import { storage } from './storage';

// Drafts for the new-dweet editor, kept in this browser's localStorage.
// Same keys and format as the drafts of the Django frontend (lionleaf/dwitter#548).

export interface Draft {
  id: string;
  name: string;
  code: string;
  savedAt: number;
}

export interface Autosave {
  code: string;
  savedAt: number;
}

const STORAGE_AUTOSAVE = 'dwitter:draft:current';
const STORAGE_DRAFTS = 'dwitter:drafts';

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    // localStorage disabled or the value is not JSON
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // localStorage full or disabled
  }
}

export function readAutosave(): Autosave | null {
  const stored = readJson<Autosave | null>(STORAGE_AUTOSAVE, null);
  return stored && typeof stored.code === 'string' && stored.code
    ? stored
    : null;
}

export function writeAutosave(code: string) {
  writeJson(STORAGE_AUTOSAVE, { code, savedAt: Date.now() });
}

export function clearAutosave() {
  try {
    storage.removeItem(STORAGE_AUTOSAVE);
  } catch {
    // localStorage disabled
  }
}

export function readDrafts(): Draft[] {
  const drafts = readJson<Draft[]>(STORAGE_DRAFTS, []);
  return Array.isArray(drafts) ? drafts : [];
}

// Each of these returns the new list of drafts, newest first

export function addDraft(code: string): Draft[] {
  const savedAt = Date.now();
  const draft: Draft = {
    id: 'd' + savedAt.toString(36) + Math.random().toString(36).slice(2, 8),
    name: 'Untitled draft ' + new Date(savedAt).toLocaleString(),
    code,
    savedAt,
  };
  const drafts = [draft, ...readDrafts()];
  writeJson(STORAGE_DRAFTS, drafts);
  return drafts;
}

export function renameDraft(id: string, name: string): Draft[] {
  const trimmed = name.trim();
  const drafts = readDrafts().map((draft) =>
    draft.id === id && trimmed ? { ...draft, name: trimmed } : draft
  );
  writeJson(STORAGE_DRAFTS, drafts);
  return drafts;
}

export function deleteDraft(id: string): Draft[] {
  const drafts = readDrafts().filter((draft) => draft.id !== id);
  writeJson(STORAGE_DRAFTS, drafts);
  return drafts;
}
