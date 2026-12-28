import React, { useEffect, useState } from 'react';
import { useHistory } from 'react-router-dom';
import { Modal } from 'reactstrap';

const keyList: [string, string][] = [
  ['j', 'Next dweet'],
  ['k', 'Previous dweet'],
  ['a', 'Awesome the marked dweet, or take it back'],
  ['c', 'Write a comment'],
  ['f', 'Fullscreen on and off'],
  ['o', 'Open the page of the marked dweet'],
  ['Esc', 'Leave the text field'],
  ['?', 'Show or hide this list'],
];

// Room left above a dweet that a key scrolls to
const scrollMargin = 16;

const isTextField = (element: HTMLElement) =>
  element.matches(
    'input:not([type=checkbox]):not([type=radio]), textarea, select'
  ) ||
  element.isContentEditable ||
  !!element.closest('.ace_editor');

const isOnScreen = (element: HTMLElement) => {
  const rect = element.getBoundingClientRect();
  return rect.bottom > 0 && rect.top < window.innerHeight;
};

// Keyboard shortcuts for a feed. The dweets are the elements with a
// data-dweet-id inside the container; the feed marks the current one.
export const Hotkeys: React.FC<{
  container: React.RefObject<HTMLElement>;
  currentDweetId: number | null;
  onCurrentDweetChange: (id: number) => void;
}> = ({ container, currentDweetId, onCurrentDweetChange }) => {
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const history = useHistory();

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (
        event.defaultPrevented ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.isComposing
      ) {
        return;
      }
      const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
      if (isHelpOpen) {
        if (key === '?') {
          setIsHelpOpen(false);
        }
        return;
      }
      if (document.body.classList.contains('modal-open')) {
        return;
      }
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && isTextField(target)) {
        if (
          key === 'Escape' &&
          container.current?.contains(target) &&
          // The code editor has its own uses for Escape
          !target.closest('.ace_editor')
        ) {
          target.blur();
        }
        return;
      }
      if (key === '?') {
        event.preventDefault();
        setIsHelpOpen(true);
        return;
      }
      if (document.fullscreenElement) {
        if (key === 'f' && !event.repeat) {
          document.exitFullscreen();
        }
        return;
      }
      const isMove = key === 'j' || key === 'k';
      if (!isMove && (event.repeat || !['a', 'c', 'f', 'o'].includes(key))) {
        return;
      }
      const cards = Array.from(
        container.current?.querySelectorAll<HTMLElement>('[data-dweet-id]') ||
          []
      );
      if (cards.length === 0) {
        return;
      }
      const select = (card: HTMLElement, scroll: boolean) => {
        onCurrentDweetChange(Number(card.dataset.dweetId));
        if (scroll) {
          window.scrollTo(
            0,
            card.getBoundingClientRect().top + window.scrollY - scrollMargin
          );
        }
      };

      const index = cards.findIndex(
        (card) => card.dataset.dweetId === String(currentDweetId)
      );
      if (index === -1 || !isOnScreen(cards[index])) {
        // No dweet is marked, or the reader has scrolled away from it. Start
        // from the dweet that fills the screen now, and only mark it: an
        // action must not hit a dweet that was not marked when the key went
        // down.
        const card =
          cards.find(
            (card) =>
              card.getBoundingClientRect().bottom > window.innerHeight / 2
          ) || cards[cards.length - 1];
        select(card, isMove);
        return;
      }
      const card = cards[index];
      const click = (name: string) =>
        card.querySelector<HTMLElement>(`[data-hotkey=${name}]`)?.click();

      if (isMove) {
        const next = cards[index + (key === 'j' ? 1 : -1)];
        if (next) {
          select(next, true);
        } else if (key === 'k') {
          // Above the first dweet is the top of the page
          window.scrollTo(0, 0);
        }
        // Below the last dweet nothing happens: it is at the top of the
        // screen, so the feed is already loading the next ones
      } else if (key === 'a') {
        click('awesome');
      } else if (key === 'f') {
        click('fullscreen');
      } else if (key === 'c') {
        // Keep the letter out of the comment
        event.preventDefault();
        card.querySelector<HTMLElement>('[data-hotkey=comment]')?.focus();
      } else if (key === 'o') {
        history.push('/d/' + card.dataset.dweetId);
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [container, currentDweetId, onCurrentDweetChange, isHelpOpen, history]);

  return (
    <>
      <button
        type="button"
        className="hotkey-help-button d-none d-md-block"
        title="Keyboard shortcuts"
        aria-label="Keyboard shortcuts"
        onClick={(e) => {
          e.currentTarget.blur();
          setIsHelpOpen(true);
        }}
      >
        ?
      </button>
      <Modal
        isOpen={isHelpOpen}
        keyboard={true}
        toggle={() => setIsHelpOpen(!isHelpOpen)}
      >
        <div className="p-3">
          <div
            className="mb-3"
            style={{
              fontWeight: 'bold',
              textAlign: 'center',
              position: 'relative',
            }}
          >
            <button
              type="button"
              className="btn btn-link"
              style={{
                position: 'absolute',
                right: 0,
                top: 0,
                fontWeight: 'normal',
                margin: 0,
                padding: 0,
                border: 'none',
              }}
              onClick={() => setIsHelpOpen(false)}
            >
              close
            </button>
            Keyboard shortcuts
          </div>
          {keyList.map(([key, description]) => (
            <div key={key} className="d-flex align-items-center mb-2">
              <div style={{ width: 64 }}>
                <kbd className="hotkey-key">{key}</kbd>
              </div>
              <div>{description}</div>
            </div>
          ))}
          <div
            className="mt-3"
            style={{ fontSize: 14, color: 'var(--secondaryTextColor)' }}
          >
            The keys do not work while you type, or after a click inside a
            running dweet. Click next to the dweet to get them back.
          </div>
        </div>
      </Modal>
    </>
  );
};
