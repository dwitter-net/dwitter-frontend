import React, { useEffect, useState } from 'react';
import './App.scss';

import './linkify';

import {
  BrowserRouter as Router,
  Switch,
  Route,
  Redirect,
  RouteComponentProps,
} from 'react-router-dom';
import { Feed, FeedProps } from './Feed';
import { Login } from './Login';
import { Register } from "./Register";
import { AppContext, Context, themeForMode } from './Context';
import { About } from './About';
import { Modal } from 'reactstrap';
import { Create } from './Create';
import { SingleDweet } from './SingleDweet';
import { Settings } from './Settings';
import { LoginForm } from './LoginForm';
import { Helmet } from 'react-helmet';
import { Header } from './Header';
import { NotFound } from './NotFound';
import { takeOverDjangoSession } from './api';
import { storage } from './storage';

const NewFeed = (props: RouteComponentProps) => (
  <Feed name="New dweets" order_by="-posted" period="all" {...props} />
);

const RandomFeed = (props: RouteComponentProps) => (
  <Feed name="Random dweets" order_by="?" period="all" {...props} />
);

const TopFeed = (
  props: RouteComponentProps & { period: FeedProps['period'] }
) => <Feed name="Top dweets" order_by="-awesome_count" {...props} />;

const HotFeed = (props: RouteComponentProps) => (
  <Feed name="Hot dweets" order_by="-hotness" {...props} />
);

const NewHashtagFeed = (props: RouteComponentProps<{ hashtag: string }>) => (
  <Feed
    name={'New dweets for #' + props.match.params.hashtag}
    order_by="-posted"
    {...props}
  />
);

const TopHashtagFeed = (props: RouteComponentProps<{ hashtag: string }>) => (
  <Feed
    name={'Top dweets for #' + props.match.params.hashtag}
    order_by="-awesome_count"
    {...props}
  />
);

const HotHashtagFeed = (props: RouteComponentProps<{ hashtag: string }>) => (
  <Feed
    name={'Hot dweets for #' + props.match.params.hashtag}
    order_by="-hotness"
    {...props}
  />
);

const HotUserFeed = (props: RouteComponentProps<{ username: string }>) => (
  <Feed
    name={'Hot dweets for u/' + props.match.params.username}
    order_by="-hotness"
    {...props}
  />
);

const TopUserFeed = (props: RouteComponentProps<{ username: string }>) => (
  <Feed
    name={'Top dweets for u/' + props.match.params.username}
    order_by="-awesome_count"
    {...props}
  />
);

const NewUserFeed = (props: RouteComponentProps<{ username: string }>) => (
  <Feed
    name={'New dweets for u/' + props.match.params.username}
    order_by="-posted"
    {...props}
  />
);

const AwesomedUserFeed = (props: RouteComponentProps<{ username: string }>) => (
  <Feed
    name={'Dweets awesomed by u/' + props.match.params.username}
    order_by="-posted"
    awesomed={true}
    {...props}
  />
);

// The settings page has the address it had on the Django site. Only your own
// settings exist.
const UserSettings = (props: RouteComponentProps<{ username: string }>) => {
  const [context] = React.useContext(Context);
  if (!context.user) {
    return <Redirect to="/accounts/login/" />;
  }
  if (context.user.username !== props.match.params.username) {
    return <NotFound />;
  }
  return <Settings {...props} />;
};

// Search results, most awesomed first. The key gives every search text its
// own feed, so results of an earlier search are not mixed in.
const SearchFeed = (props: RouteComponentProps) => {
  const text = (
    new URLSearchParams(props.location.search).get('q') || ''
  ).trim();
  return (
    <Feed
      key={text}
      name={text ? 'Search: ' + text : 'Search'}
      order_by="-awesome_count"
      period="all"
      search={text}
      {...props}
    />
  );
};

interface LoginRequest {
  reason: string;
  nextAction: string;
  promise: Promise<any>;
  resolve: () => void;
  reject: () => void;
}

function App() {
  const [currentLoginRequest, setCurrentLoginRequest] =
    useState<LoginRequest | null>(null);

  const themeMode = storage.getItem('themeMode') || 'automatic';

  const [context, setContext] = useState<AppContext>({
    theme: themeForMode(themeMode),
    user: JSON.parse(storage.getItem('user') || 'null'),
    requireLogin: async (options: { reason: string; nextAction: string }) => {
      if (storage.getItem('user')) {
        return;
      }
      if (currentLoginRequest) {
        return await currentLoginRequest.promise;
      }
      const loginPromise: Partial<LoginRequest> = { ...options };
      loginPromise.promise = new Promise((resolve, reject) => {
        loginPromise.resolve = () => resolve(undefined);
        loginPromise.reject = reject;
      });
      setCurrentLoginRequest(loginPromise as LoginRequest);
      try {
        await loginPromise.promise;
      } catch {
        setCurrentLoginRequest(null);
        throw new Error();
      }
      if (currentLoginRequest === loginPromise) {
        setCurrentLoginRequest(null);
      }
    },
  });

  useEffect(() => {
    takeOverDjangoSession().then((user) => {
      if (user) {
        setContext((context) => ({ ...context, user }));
      }
    });
  }, []);

  const faviconFolder = '/favicon-' + context.theme.key + '/';

  // The window around the page (title bar of an installed app, browser bar on
  // a phone) takes the colour of the header, in whichever theme is in use
  const headerColor = context.theme.mainBackgroundColor;
  useEffect(() => {
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.removeAttribute('media');
      meta.setAttribute('content', headerColor);
    });
  }, [headerColor]);

  return (
    <Context.Provider
      value={[context, (partial) => setContext({ ...context, ...partial })]}
    >
      <style>
        {`:root {${Object.entries(context.theme)
          .map(([key, value]) => '--' + key + ': ' + value)
          .join(';')}}`}
      </style>
      <Router>
        <div
          className="App"
          style={{
            background: context.theme.pageBackgroundColor,
            color: context.theme.mainTextColor,
          }}
        >
          <Helmet titleTemplate={'%s | Dwitter.net'}>
            <title>Dwitter.net - Javascript demos in 140 characters</title>
            <link
              rel="apple-touch-icon"
              sizes="180x180"
              href={faviconFolder + 'apple-touch-icon.png'}
            />
            <link
              rel="icon"
              type="image/png"
              sizes="32x32"
              href={faviconFolder + 'favicon-32x32.png'}
            />
            <link
              rel="icon"
              type="image/png"
              sizes="16x16"
              href={faviconFolder + 'favicon-16x16.png'}
            />
          </Helmet>
          <Header />
          <Switch>
            <Route
              path="/accounts/login/"
              exact={true}
              component={Login}
            ></Route>
            <Route
              path="/accounts/register/"
              exact={true}
              component={Register}
            ></Route>
            <Route path="/create" exact={true} component={Create}></Route>
            <Route
              path="/u/:username/settings"
              exact={true}
              component={UserSettings}
            />
            {context.user && (
              // The address the settings page used to have in this frontend
              <Redirect
                from={'/' + context.user.username + '/settings'}
                exact={true}
                to={'/u/' + context.user.username + '/settings'}
              />
            )}
            <Route path="/d/:id" exact={true} component={SingleDweet} />
            <Route path="/new" exact={true} component={NewFeed} />
            <Redirect from="/top" exact={true} to="/top/month" />
            <Route
              path="/top/week"
              exact={true}
              component={(props: RouteComponentProps) => (
                <TopFeed period="week" {...props} />
              )}
            />
            <Route
              path="/top/month"
              exact={true}
              component={(props: RouteComponentProps) => (
                <TopFeed period="month" {...props} />
              )}
            />
            <Route
              path="/top/year"
              exact={true}
              component={(props: RouteComponentProps) => (
                <TopFeed period="year" {...props} />
              )}
            />
            <Route
              path="/top/all"
              exact={true}
              component={(props: RouteComponentProps) => (
                <TopFeed period="all" {...props} />
              )}
            />
            <Route path="/random" exact={true} component={RandomFeed} />
            <Route path="/search" exact={true} component={SearchFeed} />
            <Route
              path="/h/:hashtag/top"
              exact={true}
              component={TopHashtagFeed}
            />
            <Route
              path="/h/:hashtag/hot"
              exact={true}
              component={HotHashtagFeed}
            />
            <Route path="/h/:hashtag" exact={true} component={HotHashtagFeed} />
            <Route
              path="/h/:hashtag/new"
              exact={true}
              component={NewHashtagFeed}
            />
            <Route
              path="/u/:username/top"
              exact={true}
              component={TopUserFeed}
            />
            <Route
              path="/u/:username/hot"
              exact={true}
              component={HotUserFeed}
            />
            <Route path="/u/:username" exact={true} component={NewUserFeed} />
            <Route
              path="/u/:username/new"
              exact={true}
              component={NewUserFeed}
            />
            <Route
              path="/u/:username/awesome"
              exact={true}
              component={AwesomedUserFeed}
            />
            <Route path="/about" exact={true} component={About} />

            <Route path="/" exact={true} component={HotFeed} />
            <Route path="/hot" exact={true} component={HotFeed} />
            <Route component={NotFound} />
          </Switch>
        </div>
        <Modal
          isOpen={!!currentLoginRequest}
          keyboard={true}
          toggle={() => currentLoginRequest && currentLoginRequest.reject()}
        >
          <div className="p-3">
            <div className="d-flex justify-content-center align-items-center flex-column">
              <div className="d-flex justify-content-center align-items-stretch flex-column">
                <div
                  className="alert alert-info"
                  style={{
                    marginTop: 16,
                    marginBottom: 32,
                    maxWidth: 16 * 18,
                  }}
                >
                  {currentLoginRequest && currentLoginRequest.reason}
                </div>

                {currentLoginRequest && (
                  <LoginForm
                    nextAction={currentLoginRequest.nextAction}
                    onLogin={() => {
                      currentLoginRequest.resolve();
                      setCurrentLoginRequest(null);
                    }}
                  />
                )}
              </div>
            </div>
          </div>
        </Modal>
      </Router>
    </Context.Provider>
  );
}

export default App;
