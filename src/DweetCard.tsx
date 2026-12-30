import React, {
  useEffect,
  useState,
  useRef,
  useContext,
  useCallback,
  useMemo,
} from 'react';
import { HashtagInput } from './HashtagInput';
import { Dweet, DweetComment, addComment, postDweet, getDweet } from './api';
import { UserView, UserViewRight } from './UserView';
import { ReportButton } from './ReportButton';
import { DeleteButton } from './DeleteButton';
import AceEditor from 'react-ace';
import 'ace-builds/src-noconflict/mode-javascript';
import 'ace-builds/src-noconflict/theme-monokai';
import {
  Dropdown,
  DropdownItem,
  DropdownMenu,
  DropdownToggle,
  Modal,
} from 'reactstrap';
import Linkify from 'react-linkify';
import { Context } from './Context';
import { Link, Redirect } from 'react-router-dom';
import hljs from 'highlight.js/lib/core';
import javascriptHLJS from 'highlight.js/lib/languages/javascript';
import Switch from 'react-switch';
import {
  compressCode,
  getDweetLength,
  getUncompressedCode,
  isCodeCompressed,
} from './utils';
import { AwesomeButton } from './AwesomeButton';

hljs.registerLanguage('js', javascriptHLJS);

// The dweet iframe only accepts messages from origins it knows, and we only
// send to (and listen to) the origin that serves the dweets
const embedOrigin = new URL(
  import.meta.env.REACT_APP_API_EMBED_BASE_URL,
  window.location.href
).origin;

type GifState = 'idle' | 'recording' | 'processing';

// How far from the screen a dweet is loaded and unloaded, in screen heights
// (a screen shows one or two dweets). A dweet is loaded before it scrolls into
// view, so it is ready when it gets there, and it stays loaded, but paused,
// for a while after it has left, so scrolling back continues where it was.
// Farther away the iframe is removed, so a long feed does not keep them all.
const LOAD_DISTANCE = '100%';
const UNLOAD_DISTANCE = '300%';
// A dweet runs while at least this much of its canvas is on the screen
const PLAY_VISIBLE_RATIO = 0.5;

// Whether the element is within the given distance (a CSS length) above or
// below the screen, with at least the given part of it inside
function useIsInView(
  element: Element | null,
  distance: string,
  ratio: number = 0
) {
  const [isInView, setIsInView] = useState(false);
  useEffect(() => {
    if (!element) {
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        setIsInView(entry.isIntersecting && entry.intersectionRatio >= ratio);
      },
      { rootMargin: `${distance} 0px`, threshold: ratio }
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, [element, distance, ratio]);
  return isInView;
}

const optionButtonStyle = (isEmptyStateDweet: boolean): React.CSSProperties => ({
  marginLeft: 16,
  padding: 0,
  border: 'none',
  ...(isEmptyStateDweet
    ? { background: 'var(--blue)', borderRadius: 4, opacity: 0.33 }
    : {}),
});

interface Props {
  dweet: Dweet | null;
}

interface HLJSNodeObject {
  kind: string;
  children: HLJSNode[];
}

type HLJSNode = HLJSNodeObject | string;

function renderHLJSNode(node: HLJSNode, i: number) {
  if (typeof node === 'string') {
    return <span key={i}>{node}</span>;
  }
  return (
    <span key={i} className={'hljs-' + node.kind}>
      {node.children.map((child, j) => renderHLJSNode(child, j))}
    </span>
  );
}

export const DweetCard: React.FC<Props> = (props) => {
  const [iframeContainer, setIframeContainer] = useState<HTMLDivElement | null>(
    null
  );
  const [iframe, setIframe] = useState<HTMLIFrameElement | null>(null);
  const [shouldExpandComments, setShouldExpandComments] = useState(false);
  const [updatedDweet, setUpdatedDweet] = useState<Dweet | null>(null);
  const [replyText, setReplyText] = useState('');
  const [isLoaded, setIsLoaded] = useState(false);
  // The iframe whose page has loaded, which can be sent messages
  const loadedIframe = useRef<HTMLIFrameElement | null>(null);
  const [gifState, setGifState] = useState<GifState>('idle');
  const [showFps, setShowFps] = useState(false);
  const [showMoreMenu, setShowMoreMenu] = useState(false);
  // Changing the key makes React replace the iframe, which restarts the dweet
  const [iframeKey, setIframeKey] = useState(0);

  const [remixText, setRemixText] = useState('');
  const [hasDweetChanged, setHasDweetChanged] = useState(false);
  const [hasCodeBeenFocused, setHasCodeBeenFocused] = useState(false);

  const [newDweetRedirect, setNewDweetRedirect] = useState<string | null>(null);

  const [context] = useContext(Context);

  const isEmptyStateDweet = props.dweet === null;
  const isOnScreen = useIsInView(iframeContainer, '0px');
  const isMostlyOnScreen = useIsInView(
    iframeContainer,
    '0px',
    PLAY_VISIBLE_RATIO
  );
  const isNear = useIsInView(iframeContainer, LOAD_DISTANCE);
  const isFar = !useIsInView(iframeContainer, UNLOAD_DISTANCE);

  useEffect(() => {
    if (isNear) {
      setIsLoaded(true);
    } else if (isFar) {
      setIsLoaded(false);
    }
  }, [isNear, isFar]);

  const isNSFW = ((updatedDweet || props.dweet)?.comments || []).some(
    (x) => x.text.toUpperCase().indexOf('#NSFW') >= 0
  );

  // A GIF recording lives inside the iframe, so the iframe stays, and keeps
  // running, until the recording is done. A dweet behind a "click to play"
  // curtain is started by the reader, inside the iframe, where we can neither
  // see nor pause it, so that one is only loaded while it is on the screen.
  const shouldShowIframe =
    ((isNSFW ? isOnScreen : isLoaded) || gifState !== 'idle') &&
    !isEmptyStateDweet;
  const shouldPlay = isMostlyOnScreen || gifState === 'recording';

  useEffect(() => {
    const handler = (event: MessageEvent) => {
      if (event.source !== iframe?.contentWindow) {
        return;
      }
      if (event.origin !== embedOrigin) {
        return;
      }

      if (event.data.type === 'error') {
        setError(event.data.error);
      }
      if (event.data.msg === 'finished') {
        // The iframe has encoded the GIF and started the download
        setGifState('idle');
      }
    };

    window.addEventListener('message', handler);
    // clean up
    return () => window.removeEventListener('message', handler);
  }, [iframe]);

  const postToIframe = (message: unknown) => {
    iframe?.contentWindow?.postMessage(message, embedOrigin);
  };

  // Only the dweets on the screen run. A dweet starts by itself when its
  // iframe loads, having drawn its first frame, and is told to pause and play
  // as it scrolls out of and into view.
  useEffect(() => {
    if (iframe && iframe === loadedIframe.current && !isNSFW) {
      postToIframe(shouldPlay ? 'play' : 'pause');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shouldPlay]);

  const onRecordClick = () => {
    if (gifState === 'idle') {
      postToIframe({
        msg: 'startGifRecord',
        dweetId: String(dweet.id),
        username: dweet.author.username,
      });
      setGifState('recording');
    } else if (gifState === 'recording') {
      postToIframe('stopGifRecord');
      setGifState('processing');
    } else {
      postToIframe('abortGifProcessing');
      setGifState('idle');
    }
  };

  const [showShareModal, setShowShareModal] = useState(false);
  const [showRemixListModal, setShowRemixListModal] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);

  const dweet: Dweet = (updatedDweet ? updatedDweet : props.dweet) || {
    id: -1,
    deleted: false,
    code: '',
    awesome_count: 0,
    author: {
      id: -1,
      username: '',
      avatar: '',
    },
    posted: '',
    link: '',
    has_user_awesomed: false,
    comments: [],
    remix_of: null,
    remixes: [],
  };

  const [code, setCode] = useState(dweet?.code || '');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const originalCode = useMemo(() => dweet?.code || '', []);
  const isOriginalCodeCompressed = useMemo(
    () => isCodeCompressed(originalCode),
    [originalCode]
  );

  const [error, setError] = useState('');

  const shouldStickyFirstComment =
    dweet.comments.length > 0 &&
    dweet.comments[0].author.id === dweet.author.id;

  const shouldCollapseComments =
    dweet.comments.length > 6 && !shouldExpandComments;
  const comments = shouldCollapseComments
    ? dweet.comments.slice(dweet.comments.length - 5)
    : dweet.comments;

  const getCompressedCode = useCallback(() => {
    if (isOriginalCodeCompressed && !hasDweetChanged) {
      // if the dweet has not been edited, recover original compressed code
      return originalCode;
    }

    let compressedCode = compressCode(code);

    try {
      encodeURIComponent(compressedCode);
      setError('');
      return compressedCode;
    } catch (e) {
      setError('An error occurred while trying to compress the code');
      return code;
    }
  }, [code, originalCode, hasDweetChanged, isOriginalCodeCompressed]);

  const encodedCode = useMemo(() => {
    try {
      const ec = encodeURIComponent(code);
      return ec;
    } catch (e) {
      setError('Encoding error');
      return '';
    }
  }, [code, setError]);

  if (dweet.deleted) {
    return (
      <div className="card p-3 mb-3">
        <div className="d-flex align-items-center mb-3">
          <span style={{ textAlign: 'left' }}>
            [ this dweet no longer exists ]
          </span>
          <div style={{ flex: 1 }} />
          <RemixOf dweet={dweet} />
        </div>
      </div>
    );
  }

  return (
    <div className="card p-3 mb-3">
      <div
        style={{
          padding: '0 0 56.25%',
          position: 'relative',
          height: 0,
          width: '100%',
          marginBottom: 16,
        }}
      >
        <div
          ref={setIframeContainer}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
          }}
        >
          {shouldShowIframe && (
            <iframe
              key={iframeKey}
              ref={setIframe}
              title={'dweet_' + dweet.id}
              src={
                `${import.meta.env.REACT_APP_API_EMBED_BASE_URL}id/${dweet.id}` +
                `?${isNSFW ? 'spoiler' : 'autoplay'}=true&code=${encodedCode}`
              }
              // allow-downloads: the iframe saves the recorded GIF
              sandbox="allow-same-origin allow-scripts allow-downloads"
              onLoad={(e) => {
                // A (re)loaded iframe has lost any recording and shows no FPS
                setGifState('idle');
                loadedIframe.current = e.currentTarget;
                if (showFps) {
                  postToIframe('showStats');
                }
                if (!shouldPlay && !isNSFW) {
                  // Loaded ahead: it waits until it is on the screen
                  postToIframe('pause');
                }
              }}
              style={{
                width: '100%',
                height: '100%',
                border: 0,
                borderRadius: 2,
              }}
            />
          )}
        </div>
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          marginBottom: 32,
        }}
      >
        <div style={{ flex: 1 }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'stretch',
            }}
          >
            <AwesomeButton dweet={dweet} onUpdate={setUpdatedDweet} />
          </div>
        </div>
        {context.user && dweet.author.id === context?.user.id ? (
          // Swap report button with delete for your own dweet
          <DeleteButton
            dweetId={dweet.id}
            isEmptyStateDweet={isEmptyStateDweet}
            onDeleted={() => {
              setUpdatedDweet({ ...dweet, deleted: true });
            }}
          />
        ) : (
          <>
            {context.user &&
              context?.user.is_staff && ( // Extra delete button for mods
                <span>
                  <DeleteButton
                    dweetId={dweet.id}
                    isEmptyStateDweet={isEmptyStateDweet}
                    onDeleted={() => {
                      setUpdatedDweet({ ...dweet, deleted: true });
                    }}
                  />
                </span>
              )}
            <div style={{ marginLeft: 16 }}>
              <ReportButton
                dweetId={dweet.id}
                isEmptyStateDweet={isEmptyStateDweet}
              />
            </div>
          </>
        )}
        <a
          // We make this a link, so users can ctrl-click to open in a new tab
          href={'/d/' + dweet.id}
          style={{
            marginLeft: 16,
            ...(isEmptyStateDweet
              ? { background: 'var(--blue)', borderRadius: 4, opacity: 0.33 }
              : {}),
          }}
          onClick={(e) => {
            e.preventDefault();
            if (isEmptyStateDweet) {
              return;
            }
            setShowShareModal(true);
          }}
        >
          share
        </a>
        {dweet.remixes.length > 0 && (
          <button
            type="button"
            className="btn btn-link"
            style={{
              marginLeft: 16,
              padding: 0,
              border: 'none',
              ...(isEmptyStateDweet
                ? { background: 'var(--blue)', borderRadius: 4, opacity: 0.33 }
                : {}),
            }}
            onClick={() => {
              if (isEmptyStateDweet) {
                return;
              }
              setShowRemixListModal(true);
            }}
          >
            {dweet.remixes.length} remix{dweet.remixes.length > 1 && 'es'}
          </button>
        )}
        <button
          type="button"
          className="btn btn-link"
          data-hotkey="fullscreen"
          style={{
            marginLeft: 16,
            padding: 0,
            border: 'none',
            ...(isEmptyStateDweet
              ? { background: 'var(--blue)', borderRadius: 4, opacity: 0.33 }
              : {}),
          }}
          onClick={() => {
            if (isEmptyStateDweet) {
              return;
            }
            iframeContainer?.requestFullscreen();
          }}
        >
          fullscreen
        </button>
        {gifState !== 'idle' && (
          // A running recording is shown here, so it can be stopped without
          // opening the menu
          <button
            type="button"
            className="btn btn-link"
            style={{
              ...optionButtonStyle(isEmptyStateDweet),
              // Red while recording, like a record light
              ...(gifState === 'recording' ? { color: 'var(--red)' } : {}),
            }}
            title={
              gifState === 'recording'
                ? 'Stop recording and save the GIF'
                : 'Cancel creating the GIF'
            }
            onClick={onRecordClick}
          >
            {gifState === 'recording' ? 'stop recording' : 'processing…'}
          </button>
        )}
        <Dropdown
          isOpen={showMoreMenu}
          toggle={() => setShowMoreMenu(!showMoreMenu)}
          style={{ marginLeft: 16 }}
        >
          <DropdownToggle
            tag="button"
            type="button"
            className="btn btn-link"
            style={{ ...optionButtonStyle(isEmptyStateDweet), marginLeft: 0 }}
            disabled={isEmptyStateDweet}
            aria-label="More options"
            title="More options"
          >
            ☰
          </DropdownToggle>
          <DropdownMenu right={true}>
            <DropdownItem
              style={{ color: context.theme.primary }}
              // A restart would throw away a running recording
              disabled={gifState !== 'idle' || !iframe}
              onClick={() => setIframeKey(iframeKey + 1)}
            >
              restart
            </DropdownItem>
            <DropdownItem
              style={{ color: context.theme.primary }}
              disabled={gifState !== 'idle' || !iframe}
              onClick={onRecordClick}
            >
              record GIF
            </DropdownItem>
            <DropdownItem
              style={{ color: context.theme.primary }}
              onClick={() => {
                postToIframe(showFps ? 'hideStats' : 'showStats');
                setShowFps(!showFps);
              }}
            >
              {showFps ? 'hide FPS' : 'show FPS'}
            </DropdownItem>
          </DropdownMenu>
        </Dropdown>
      </div>
      <div className="d-flex align-items-center mb-3">
        <UserView user={dweet.author} />
        <div style={{ flex: 1 }} />
        <RemixOf dweet={dweet} />
      </div>
      <div
        style={{
          background: context.theme.codeEditorBackgroundColor,
          marginLeft: -16,
          marginRight: -16,
          padding: 16,
          color: 'gray',
          fontFamily: 'monospace',
          ...(isEmptyStateDweet ? { color: '#0000' } : {}),
        }}
      >
        function u(t){' {'}
        {dweet.id !== -1 &&
          (isEmptyStateDweet ||
            isCodeCompressed(originalCode) ||
            hasCodeBeenFocused) && (
            <label
              style={{ float: 'right', margin: 0, cursor: 'pointer' }}
              className="d-flex align-items-center"
            >
              <span className="mr-3">Compressed</span>
              <Switch
                onColor={context.theme.primary}
                offColor={context.theme.switchOffBackgroundColor}
                height={16}
                width={40}
                checkedIcon={<span />}
                uncheckedIcon={<span />}
                checked={isCodeCompressed(code)}
                onChange={() =>
                  setCode((old) =>
                    isCodeCompressed(old)
                      ? getUncompressedCode(old, setError)
                      : getCompressedCode()
                  )
                }
              />
            </label>
          )}
        <div
          className="d-flex flex-column"
          style={{ height: 64 + 16, marginBottom: 16, marginTop: 8 }}
        >
          {!isEmptyStateDweet && (
            <AceEditor
              showGutter={false}
              wrapEnabled={true}
              showPrintMargin={false}
              highlightActiveLine={false}
              fontSize={14}
              value={code}
              mode="javascript"
              theme="monokai"
              onFocus={() => {
                setHasCodeBeenFocused(true);
              }}
              onChange={(code) => {
                setCode(code);
                setError('');
                setHasDweetChanged(code !== originalCode);
              }}
              style={{
                width: '100%',
                flex: 1,
                border: 0,
                background: 'transparent',
                color: 'white',
              }}
            />
          )}
        </div>
        {'} //'}{' '}
        <span
          style={{
            color: getDweetLength(code) > 140 ? 'red' : 'inherit',
          }}
        >
          {getDweetLength(code)}/140
        </span>
        <div style={{ float: 'right' }}>
          <a
            className="no-link-styling"
            href={'https://dwitter.net/d/' + dweet.id}
          >
            <span className="mr-3">{'/d/' + dweet.id}</span>

            {new Date(dweet.posted).toLocaleString()}
          </a>
        </div>
        <div>
          <pre style={{ color: 'red' }}>{error}</pre>
        </div>
        <div>
          <form
            style={{ marginTop: 32 }}
            onSubmit={async (e) => {
              e.preventDefault();

              try {
                await context.requireLogin({
                  reason:
                    'You need to be logged in to post dweets. Please log in now and your remix will immediately publish.',
                  nextAction: 'post remix',
                });
                const new_dweet = await postDweet(code, remixText, dweet.id);
                setNewDweetRedirect('/d/' + new_dweet.id);
              } catch {
                console.log('Failed to post remix');
              }
            }}
          >
            {newDweetRedirect && <Redirect to={newDweetRedirect} />}
            <div
              // An input group puts the button next to the input, so a long
              // text never ends up underneath it
              className={
                'input-group' + (remixText ? ' shadow-primary border-radius' : '')
              }
              style={{
                display: hasCodeBeenFocused ? 'flex' : 'none',
              }}
            >
              <HashtagInput
                type="text"
                disabled={isEmptyStateDweet}
                ref={inputRef}
                style={{
                  background: 'transparent',
                  color: 'white',
                  borderColor: 'gray',
                  border: '1px solid',
                }}
                placeholder={
                  hasDweetChanged
                    ? 'Add a caption here...'
                    : 'Change the code...'
                }
                className="form-control"
                value={remixText}
                onValueChange={setRemixText}
              />
              <div className="input-group-append">
                <button
                  style={{
                    borderTopLeftRadius: 0,
                    borderBottomLeftRadius: 0,
                    ...(isEmptyStateDweet ? { color: '#0000' } : {}),
                  }}
                  className={
                    'btn ' + (hasDweetChanged ? 'btn-primary' : 'btn-secondary')
                  }
                  disabled={
                    !hasDweetChanged ||
                    isEmptyStateDweet ||
                    getDweetLength(code) > 140
                  }
                >
                  Post as Remix
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
      {shouldStickyFirstComment && (
        <div
          style={{
            padding: 16,
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            fontWeight: 'bold',
            borderBottom:
              dweet.comments.length > 1
                ? `1px solid ${context.theme.secondaryBorderColor}`
                : 'none',
          }}
        >
          <Linkify
            componentDecorator={(decoratedHref, decoratedText, key) => (
              <a
                target="_blank"
                href={decoratedHref}
                rel="noopener noreferrer"
                key={key}
              >
                {decoratedText}
              </a>
            )}
          >
            {dweet.comments[0].text}
          </Linkify>
        </div>
      )}
      {shouldCollapseComments && (
        <div style={{ padding: 16, textAlign: 'center' }}>
          <button
            type="button"
            className="btn btn-link"
            style={{ margin: 0, padding: 0, border: 'none' }}
            onClick={() => setShouldExpandComments(true)}
          >
            Show more comments...
          </button>
        </div>
      )}
      {comments.slice(shouldStickyFirstComment ? 1 : 0).map((comment) => {
        return (
          <DweetCommentView
            key={comment.id}
            comment={comment}
            deletePermission={
              context.user && comment.author.id === context?.user.id
            }
            moderator={context?.user ? context?.user.is_staff : false}
            isEmptyStateDweet={isEmptyStateDweet}
          />
        );
      })}
      <form
        style={{ marginTop: 32 }}
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await context.requireLogin({
              reason:
                'You need to log in in order to post this comment! Log in now, and this comment will be posted: ' +
                replyText,
              nextAction: 'post comment',
            });
          } catch {
            return;
          }
          try {
            setUpdatedDweet(await addComment(dweet.id, replyText));
            setReplyText('');
            inputRef.current?.blur();
          } catch (e) {
            alert('Error posting comment');
          }
        }}
      >
        <div
          className={
            'input-group' + (replyText ? ' shadow-primary border-radius' : '')
          }
        >
          <HashtagInput
            type="text"
            disabled={isEmptyStateDweet}
            ref={inputRef}
            data-hotkey="comment"
            className="form-control"
            value={replyText}
            onValueChange={setReplyText}
          />
          <div className="input-group-append">
            <button
              style={{
                borderTopLeftRadius: 0,
                borderBottomLeftRadius: 0,
                ...(isEmptyStateDweet ? { color: '#0000' } : {}),
              }}
              className={
                'btn ' +
                (replyText.length === 0 ? 'btn-secondary' : 'btn-primary')
              }
              disabled={replyText.length === 0 || isEmptyStateDweet}
            >
              Comment
            </button>
          </div>
        </div>
      </form>

      <Modal
        isOpen={showRemixListModal}
        toggle={() => setShowRemixListModal(!showRemixListModal)}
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
              onClick={() => setShowRemixListModal(false)}
            >
              close
            </button>
            Remixes of d/{dweet.id}
          </div>

          <DweetList dweet_ids={dweet.remixes} />
        </div>
      </Modal>

      <Modal
        isOpen={showShareModal}
        keyboard={true}
        toggle={() => setShowShareModal(!showShareModal)}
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
              onClick={() => setShowShareModal(false)}
            >
              close
            </button>
            Share d/{dweet.id}
          </div>
          <label>Permalink</label>
          <input
            className="form-control mb-3"
            type="text"
            readOnly={true}
            value={'https://dwitter.net/d/' + dweet.id}
          />

          <label>Iframe embed</label>
          <input
            className="form-control"
            type="text"
            readOnly={true}
            value={`<iframe width=500 height=570 frameBorder="0" src="https://www.dwitter.net/e/${dweet.id}" allowFullScreen="true"></iframe>`}
          />
        </div>
      </Modal>
    </div>
  );
};

// When a comment was posted: how long ago for a recent one, the date for others
export function commentTime(posted: string, now: number = Date.now()) {
  const minutes = Math.floor((now - new Date(posted).getTime()) / 60000);
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < 60) {
    return minutes + 'm ago';
  }
  if (minutes < 60 * 24) {
    return Math.floor(minutes / 60) + 'h ago';
  }
  if (minutes < 60 * 24 * 7) {
    return Math.floor(minutes / (60 * 24)) + 'd ago';
  }
  return new Date(posted).toLocaleDateString();
}

const DweetCommentView: React.FC<{
  comment: DweetComment;
  deletePermission: boolean | null;
  isEmptyStateDweet: boolean;
  moderator: boolean;
}> = ({ comment, deletePermission, moderator, isEmptyStateDweet }) => {
  let originalText = comment.text;
  let parts: { text: string; type: 'text' | 'code' }[] = [
    { text: '', type: 'text' },
  ];
  let isInsideBacktickPair = false;
  let j = 0;
  const [deleted, setDeleted] = useState(false);

  if (deleted) {
    return null;
  }

  while (j < originalText.length) {
    const letter = originalText[j];
    if (letter === '\\' && isInsideBacktickPair) {
      if (originalText[j + 1] === '`') {
        parts[parts.length - 1].text += '`';
        j += 2;
        continue;
      }
    }
    if (letter === '`') {
      if (!isInsideBacktickPair) {
        isInsideBacktickPair = true;
        j++;
        parts.push({ text: '', type: 'code' });
        continue;
      } else {
        isInsideBacktickPair = false;
        j++;
        parts.push({ text: '', type: 'text' });
        continue;
      }
    }

    parts[parts.length - 1].text += letter;
    j++;
  }
  return (
    <div key={comment.id} style={{ marginTop: 16 }} className="hover-parent">
      <div
        className="hover-parent"
        style={{
          float: 'right',
          padding: '2px 8px',
          fontSize: 10,
          borderRadius: 4,
          background: '#f5f5f5',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div className="show-on-parent-hover">
          {deletePermission ? (
            <DeleteButton
              commentId={comment.id}
              onDeleted={() => {
                setDeleted(true);
              }}
              isEmptyStateDweet={isEmptyStateDweet}
            />
          ) : (
            <>
              <ReportButton
                commentId={comment.id}
                isEmptyStateDweet={isEmptyStateDweet}
              />
              {moderator && ( // Mods get both buttons! :)
                <div style={{ marginLeft: 16 }}>
                  <DeleteButton
                    commentId={comment.id}
                    onDeleted={() => {
                      setDeleted(true);
                    }}
                    isEmptyStateDweet={isEmptyStateDweet}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
      <UserView user={comment.author} />
      <div style={{ marginLeft: 32 + 16 }}>
        {parts.map((commentPart, partKey) =>
          commentPart.type === 'code' ? (
            <code
              key={partKey}
              style={{
                display: 'inline-flex',
                background: 'hsl(0, 0%, 92.5%)',
                borderRadius: 4,
                padding: '2px 4px',
                fontSize: 12,
                flexWrap: 'wrap',
              }}
            >
              {hljs
                .highlight('js', commentPart.text)
                .emitter.rootNode.children.map((child: HLJSNode, i: number) =>
                  renderHLJSNode(child, i)
                )}
            </code>
          ) : (
            <Linkify
              key={partKey}
              componentDecorator={(href, text, key) => (
                <Link target="_blank" key={key} to={href}>
                  {text}
                </Link>
              )}
            >
              {commentPart.text}
            </Linkify>
          )
        )}
        {comment.posted && (
          <span
            className="comment-time"
            title={new Date(comment.posted).toLocaleString()}
          >
            {commentTime(comment.posted)}
          </span>
        )}
      </div>
    </div>
  );
};

const RemixOf: React.FC<{ dweet: Dweet }> = ({ dweet }) => {
  if (!dweet.remix_of) {
    return <></>;
  }
  if (!dweet.remix_of.deleted) {
    return (
      <>
        <span>Remix of </span>
        <Link to={'/d/' + dweet.remix_of.id} className="no-link-color mx-2">
          <span
            style={{
              opacity: '0.5',
            }}
          >
            d/
          </span>
          {dweet.remix_of.id}
        </Link>
        <span className="mr-2"> by </span>
        <UserViewRight user={dweet.remix_of.author} />
      </>
    );
  } else {
    return (
      <>
        <span>Remix of </span>
        <Link to={'/d/' + dweet.remix_of.id} className="no-link-color mx-2">
          <span
            style={{
              opacity: '0.5',
            }}
          >
            [ deleted ]
          </span>
        </Link>
      </>
    );
  }
};

const DweetList: React.FC<{ dweet_ids: number[] }> = ({ dweet_ids }) => {
  return (
    <>
      {dweet_ids.map((dweet_id, key) => (
        <DweetElement key={key} dweet_id={dweet_id} />
      ))}
    </>
  );
};

const DweetElement: React.FC<{ dweet_id: number }> = ({ dweet_id }) => {
  const [dweet, setDweet] = useState<Dweet | null>(null);

  useEffect(() => {
    getDweet(dweet_id).then((dweet) => {
      setDweet(dweet);
    });
  }, [dweet_id]); // Only run when dweet_id changes

  return (
    <>
      <Link to={'/d/' + dweet_id} className="no-link-color mx-2">
        <span
          style={{
            opacity: '0.5',
          }}
        >
          d/
        </span>
        {dweet_id}
      </Link>
      <span className="mr-2"> by </span>
      {dweet && <UserViewRight user={dweet.author} />}
      {!dweet && <span>...</span>}
      <br />
    </>
  );
};
