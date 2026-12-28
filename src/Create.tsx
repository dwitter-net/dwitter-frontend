import React, { useContext, useState } from 'react';
import Switch from 'react-switch';
import AceEditor from 'react-ace';
import { RouteComponentProps, NavLink } from 'react-router-dom';
import { postDweet } from './api';
import {
  compressCode,
  getDweetLength,
  getUncompressedCode,
  isCodeCompressed,
} from './utils';
import { Context } from './Context';
import { DraftsPanel } from './DraftsPanel';
import { clearAutosave } from './drafts';
import { ThemeBanner } from './ThemeBanner';
import { HashtagInput } from './HashtagInput';
import { storage } from './storage';

const defaultDweet = `c.width=1920 // clear the canvas
for(i=0;i<9;i++)
x.fillRect(400+i*100+S(t)*300,400,50,200) // draw 50x200 rects`;

export const Create: React.FC<RouteComponentProps> = (props) => {
  const [code, setCode] = useState(defaultDweet);
  const [comment, setComment] = useState('');
  const [compressError, setCompressError] = useState('');
  const [context] = useContext(Context);
  const length = getDweetLength(code);

  const toggleCompressed = () => {
    if (isCodeCompressed(code)) {
      setCompressError('');
      setCode(getUncompressedCode(code, setCompressError));
      return;
    }
    const compressed = compressCode(code);
    try {
      // Compressed code that cannot be put in an address cannot be run or posted
      encodeURIComponent(compressed);
      setCompressError('');
      setCode(compressed);
    } catch (e) {
      setCompressError('An error occurred while trying to compress the code');
    }
  };
  return (
    <div className="container-fluid" id="new-dweet">
      <div className="row mt-3">
        <div className="col dweet-view-col">
          <ThemeBanner />
          <div className="card p-3">
            <div
              style={{
                padding: '0 0 56.25% 0',
                position: 'relative',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: 0,
                  bottom: 0,
                }}
              >
                <iframe
                  title="player"
                  style={{ border: 0, width: '100%', height: '100%' }}
                  src={
                    import.meta.env.REACT_APP_API_EMBED_BASE_URL +
                    'blank?autoplay=true&code=' +
                    encodeURIComponent(code)
                  }
                />
              </div>
            </div>
          </div>
        </div>
        <div className="col dweet-editor-col">
          <div className="card p-3" style={{ background: '#272822' }}>
            <div
              style={{
                padding: '0 0 56.25% 0',
                position: 'relative',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  right: 0,
                  bottom: 0,
                  borderRadius: 4,
                  overflow: 'hidden',
                }}
              >
                <AceEditor
                  value={code}
                  onChange={setCode}
                  mode="javascript"
                  theme="monokai"
                  style={{ width: '100%', height: '100%' }}
                  showPrintMargin={false}
                  focus={true}
                  enableSnippets={true}
                  tabSize={2}
                />
              </div>
            </div>
            <div
              className="d-flex align-items-center mt-3"
              style={{ color: 'gray', fontFamily: 'monospace' }}
            >
              <span style={length > 140 ? { color: '#e55' } : undefined}>
                {length}/140
              </span>
              {compressError && (
                <span className="ml-3" style={{ color: '#e55' }}>
                  {compressError}
                </span>
              )}
              <label
                className="d-flex align-items-center ml-auto"
                style={{ margin: 0, cursor: 'pointer' }}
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
                  onChange={toggleCompressed}
                />
              </label>
            </div>
          </div>
        </div>
      </div>

      <div className="row mt-3">
        <div className="col">
          <div className="card p-3">
            <DraftsPanel
              code={code}
              defaultCode={defaultDweet}
              onLoad={setCode}
            />
          </div>
        </div>
        <div
          className="col"
          style={{
            justifyContent: 'flex-end',
            alignItems: 'flex-start',
            display: 'flex',
          }}
        >
          <div className="card p-3" style={{ maxWidth: 400 }}>
            <form
              style={{ display: 'flex', alignItems: 'flex-end' }}
              onSubmit={async (e) => {
                e.preventDefault();
                const dweet = await postDweet(code, comment);
                // It is posted, so there is nothing unsaved left to restore
                clearAutosave();
                props.history.push('/d/' + dweet.id);
              }}
            >
              {storage.getItem('user') ? (
                <>
                  <div style={{ flex: 1 }}>
                    <label htmlFor="title">Title</label>
                    <HashtagInput
                      id="title"
                      name="title"
                      type="text"
                      className="form-control"
                      value={comment}
                      onValueChange={setComment}
                    />
                  </div>
                  <button
                    className="btn btn-primary shadow-primary"
                    style={{ flexShrink: 0, marginLeft: 16 }}
                    disabled={getDweetLength(code) > 140}
                  >
                    Post dweet
                  </button>
                </>
              ) : (
                <p>
                  Please <NavLink to="/accounts/login">log in</NavLink> (or{' '}
                  <NavLink to="/accounts/register">register</NavLink>) to post a
                  dweet.
                  <br />
                  Your code is saved in this browser meanwhile, and offered
                  back when you return to this page.
                </p>
              )}
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
