import React, { useEffect, useRef, useState } from 'react';
import {
  Autosave,
  Draft,
  addDraft,
  clearAutosave,
  deleteDraft,
  readAutosave,
  readDrafts,
  renameDraft,
  writeAutosave,
} from './drafts';

const AUTOSAVE_DEBOUNCE_MS = 500;

interface Props {
  // The code in the editor now
  code: string;
  // The code the editor starts with; it is never autosaved
  defaultCode: string;
  // Put a draft's code in the editor
  onLoad: (code: string) => void;
}

const linkButtonStyle: React.CSSProperties = {
  padding: 0,
  border: 'none',
  verticalAlign: 'baseline',
};

export const DraftsPanel: React.FC<Props> = ({ code, defaultCode, onLoad }) => {
  const [drafts, setDrafts] = useState<Draft[]>(readDrafts);
  const [status, setStatus] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  // What was left behind by an earlier visit, offered once and not loaded by
  // itself, so a fresh visit still starts with the example dweet
  const [unsaved, setUnsaved] = useState<Autosave | null>(() => {
    const stored = readAutosave();
    return stored && stored.code !== defaultCode ? stored : null;
  });

  // Code that got into the editor without the user typing it: what the page
  // started with, or a draft that was just loaded. It is not autosaved.
  const untouchedCode = useRef<string | null>(code);
  useEffect(() => {
    if (code === untouchedCode.current) {
      return;
    }
    untouchedCode.current = null;
    // Once the user edits, the old autosave is about to be overwritten
    setUnsaved(null);
    const timer = setTimeout(() => {
      if (code === defaultCode) {
        clearAutosave();
        setStatus('');
      } else {
        writeAutosave(code);
        setStatus('Autosaved ' + new Date().toLocaleTimeString());
      }
    }, AUTOSAVE_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [code, defaultCode]);

  const load = (newCode: string, message: string) => {
    untouchedCode.current = newCode;
    onLoad(newCode);
    setStatus(message);
  };

  const finishRename = (draft: Draft, apply: boolean) => {
    if (apply && renameText.trim() && renameText.trim() !== draft.name) {
      setDrafts(renameDraft(draft.id, renameText));
    }
    setRenamingId(null);
  };

  return (
    <div>
      {unsaved && (
        <div className="alert alert-info" style={{ padding: '8px 12px' }}>
          Unsaved draft from {new Date(unsaved.savedAt).toLocaleString()}{' '}
          <button
            type="button"
            className="btn btn-link"
            style={{ ...linkButtonStyle, marginLeft: 8 }}
            onClick={() => {
              load(unsaved.code, 'Restored autosaved draft');
              setUnsaved(null);
            }}
          >
            Restore
          </button>
          <button
            type="button"
            className="btn btn-link"
            style={{ ...linkButtonStyle, marginLeft: 16 }}
            onClick={() => {
              clearAutosave();
              setUnsaved(null);
              setStatus('Autosaved draft discarded');
            }}
          >
            Discard
          </button>
        </div>
      )}

      <div className="d-flex align-items-center">
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            if (!code.trim()) {
              setStatus('Nothing to save.');
              return;
            }
            const newDrafts = addDraft(code);
            setDrafts(newDrafts);
            // Let the user name it right away
            setRenamingId(newDrafts[0].id);
            setRenameText(newDrafts[0].name);
            setStatus('Saved as draft');
          }}
        >
          Save as draft
        </button>
        <span
          role="status"
          style={{ marginLeft: 16, opacity: 0.7, fontSize: 14 }}
        >
          {status}
        </span>
      </div>

      {drafts.length > 0 && (
        <ul className="list-unstyled mb-0 mt-3">
          {drafts.map((draft) => (
            <li
              key={draft.id}
              className="d-flex align-items-center"
              style={{ marginTop: 4 }}
            >
              {renamingId === draft.id ? (
                <input
                  type="text"
                  className="form-control form-control-sm"
                  style={{ flex: 1, minWidth: 0 }}
                  aria-label="Rename draft"
                  autoFocus={true}
                  value={renameText}
                  onFocus={(e) => e.target.select()}
                  onChange={(e) => setRenameText(e.target.value)}
                  onBlur={() => finishRename(draft, true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      finishRename(draft, true);
                    } else if (e.key === 'Escape') {
                      e.preventDefault();
                      finishRename(draft, false);
                    }
                  }}
                />
              ) : (
                <button
                  type="button"
                  className="btn btn-link"
                  title="Click to rename"
                  style={{
                    ...linkButtonStyle,
                    flex: 1,
                    minWidth: 0,
                    textAlign: 'left',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                    color: 'inherit',
                  }}
                  onClick={() => {
                    setRenamingId(draft.id);
                    setRenameText(draft.name);
                  }}
                >
                  {draft.name}
                </button>
              )}
              <span
                style={{
                  marginLeft: 16,
                  opacity: 0.6,
                  fontSize: 12,
                  whiteSpace: 'nowrap',
                }}
              >
                {new Date(draft.savedAt).toLocaleString()}
              </span>
              <button
                type="button"
                className="btn btn-link"
                title="Load this draft into the editor"
                style={{ ...linkButtonStyle, marginLeft: 16 }}
                onClick={() => load(draft.code, `Loaded "${draft.name}"`)}
              >
                Load
              </button>
              <button
                type="button"
                className="btn btn-link"
                title="Delete draft"
                aria-label={`Delete draft "${draft.name}"`}
                style={{ ...linkButtonStyle, marginLeft: 16 }}
                onClick={() => {
                  if (window.confirm(`Delete draft "${draft.name}"?`)) {
                    setDrafts(deleteDraft(draft.id));
                  }
                }}
              >
                delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};
