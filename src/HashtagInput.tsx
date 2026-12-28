import React, { useContext, useEffect, useRef, useState } from 'react';
import ReactDOM from 'react-dom';
import { Context } from './Context';
import { HashtagCount, getHashtags } from './api';

// The hashtag being typed just before the caret, without the #. The rules are
// those of the backend: letters, digits and _, not starting with a digit, and
// not in a word with a colon (most likely a link).
export function hashtagBeforeCaret(text: string, caret: number): string | null {
  const word = text.slice(0, caret).match(/\S*$/)![0];
  const match = word.match(/#([_a-zA-Z][_a-zA-Z\d]*)$/);
  return match && !word.includes(':') ? match[1].toLowerCase() : null;
}

const cache = new Map<string, HashtagCount[]>();
// Set when a lookup fails, for example on a backend without the endpoint
let noLookupsBefore = 0;

const ROW_HEIGHT = 32;

type Props = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange'
> & {
  value: string;
  onValueChange: (value: string) => void;
};

// A text input that suggests existing hashtags while one is typed. The
// suggestions are put in the body, as the cards that hold the inputs cut off
// what sticks out of them.
export const HashtagInput = React.forwardRef<HTMLInputElement, Props>(
  ({ value, onValueChange, ...inputProps }, forwardedRef) => {
    const [context] = useContext(Context);
    const theme = context.theme;
    const ownRef = useRef<HTMLInputElement | null>(null);
    const [prefix, setPrefix] = useState<string | null>(null);
    const [suggestions, setSuggestions] = useState<HashtagCount[]>([]);
    // -1: none, so that Enter submits the form as usual
    const [selected, setSelected] = useState(-1);
    // Apart from selected: the list can appear under a resting mouse pointer
    const [hovered, setHovered] = useState(-1);
    const [box, setBox] = useState({ left: 0, top: 0, bottom: 0, below: 0 });

    useEffect(() => {
      setSelected(-1);
      setHovered(-1);
      if (prefix === null) {
        setSuggestions([]);
        return;
      }
      const show = (hashtags: HashtagCount[]) =>
        // A lone suggestion of what is already typed has nothing to offer
        setSuggestions(
          hashtags.length === 1 && hashtags[0].name === prefix ? [] : hashtags
        );
      const cached = cache.get(prefix);
      if (cached) {
        show(cached);
        return;
      }
      if (Date.now() < noLookupsBefore) {
        setSuggestions([]);
        return;
      }
      let cancelled = false;
      const timer = setTimeout(async () => {
        try {
          const hashtags = await getHashtags(prefix);
          cache.set(prefix, hashtags);
          if (!cancelled) {
            show(hashtags);
          }
        } catch {
          noLookupsBefore = Date.now() + 60000;
          if (!cancelled) {
            setSuggestions([]);
          }
        }
      }, 200);
      return () => {
        cancelled = true;
        clearTimeout(timer);
      };
    }, [prefix]);

    const update = (input: HTMLInputElement) => {
      const caret = input.selectionStart;
      setPrefix(
        caret !== null && caret === input.selectionEnd
          ? hashtagBeforeCaret(input.value, caret)
          : null
      );
      const rect = input.getBoundingClientRect();
      setBox({
        left: rect.left + window.scrollX,
        top: rect.top + window.scrollY,
        bottom: rect.bottom + window.scrollY,
        below: window.innerHeight - rect.bottom,
      });
    };

    const pick = (name: string) => {
      const input = ownRef.current;
      if (!input || prefix === null) {
        return;
      }
      const caret = input.selectionStart ?? value.length;
      const before = value.slice(0, caret - prefix.length) + name + ' ';
      // Also replace the rest of a hashtag that the caret is in the middle of
      const after = value.slice(caret).replace(/^[_a-zA-Z\d]*\s?/, '');
      onValueChange(before + after);
      setPrefix(null);
      requestAnimationFrame(() => {
        input.focus();
        input.setSelectionRange(before.length, before.length);
      });
    };

    const open = suggestions.length > 0;
    // Above the input when the list does not fit in the window below it and
    // there is more room above
    const height = suggestions.length * ROW_HEIGHT + 16;
    const above = box.below < height && box.top - window.scrollY > box.below;

    return (
      <>
        <input
          {...inputProps}
          ref={(input) => {
            ownRef.current = input;
            if (typeof forwardedRef === 'function') {
              forwardedRef(input);
            } else if (forwardedRef) {
              forwardedRef.current = input;
            }
          }}
          value={value}
          autoComplete="off"
          aria-autocomplete="list"
          onChange={(e) => {
            onValueChange(e.target.value);
            update(e.target);
          }}
          onClick={(e) => update(e.currentTarget)}
          onKeyUp={(e) => {
            const moved = ['ArrowLeft', 'ArrowRight', 'Home', 'End'];
            const picking = ['ArrowUp', 'ArrowDown'];
            if (moved.includes(e.key) || (!open && picking.includes(e.key))) {
              update(e.currentTarget);
            }
          }}
          onBlur={() => setPrefix(null)}
          onKeyDown={(e) => {
            if (!open) {
              return;
            }
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault();
              const step = e.key === 'ArrowDown' ? 1 : -1;
              const count = suggestions.length;
              setSelected(
                selected === -1 && step === -1
                  ? count - 1
                  : (selected + step + count) % count
              );
            } else if (e.key === 'Enter' && selected !== -1) {
              e.preventDefault();
              pick(suggestions[selected].name);
            } else if (e.key === 'Tab' && !e.shiftKey) {
              e.preventDefault();
              pick(suggestions[Math.max(selected, 0)].name);
            } else if (e.key === 'Escape') {
              setPrefix(null);
            }
          }}
        />
        {open &&
          ReactDOM.createPortal(
            <ul
              role="listbox"
              aria-label="Hashtag suggestions"
              className="hashtag-suggestions"
              style={{
                position: 'absolute',
                left: box.left,
                top: above ? box.top : box.bottom,
                transform: above ? 'translateY(-100%)' : undefined,
                zIndex: 1000,
                minWidth: 200,
                maxWidth: 'calc(100vw - 16px)',
                margin: above ? '-2px 0 0 0' : '2px 0 0 0',
                padding: '4px 0',
                listStyle: 'none',
                textAlign: 'left',
                borderRadius: 4,
                boxShadow: '0 2px 8px rgba(0, 0, 0, 0.3)',
                border: '1px solid ' + theme.secondaryBorderColor,
                background: theme.focusedTextInputBackgroundColor,
                color: theme.focusedTextInputTextColor,
              }}
            >
              {suggestions.map((hashtag, index) => (
                <li
                  key={hashtag.name}
                  role="option"
                  aria-selected={index === selected}
                  // Keeps the focus in the input
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => pick(hashtag.name)}
                  onMouseEnter={() => setHovered(index)}
                  onMouseLeave={() => setHovered(-1)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    height: ROW_HEIGHT,
                    padding: '4px 12px',
                    cursor: 'pointer',
                    ...(index === selected || index === hovered
                      ? {
                          background: theme.primaryBackgroundTint,
                          color: theme.primaryTextTint,
                        }
                      : {}),
                  }}
                >
                  <span
                    style={{
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    #{hashtag.name}
                  </span>
                  <span style={{ marginLeft: 16, opacity: 0.6 }}>
                    {hashtag.dweet_count}
                  </span>
                </li>
              ))}
            </ul>,
            document.body
          )}
      </>
    );
  }
);
