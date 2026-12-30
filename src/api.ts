import { storage } from './storage';

export interface User {
  id: number;
  username: string;
  avatar: string;
}

export interface LoggedInUser {
  id: number;
  username: string;
  avatar: string;
  email: string;
  is_staff: boolean;
}

export interface DweetComment {
  id: number;
  text: string;
  posted: string;
  author: User;
  reply_to: number;
  deleted: boolean;
}

export interface Dweet {
  id: number;
  deleted: boolean;
  code: string;
  posted: string;
  author: User;
  link: string;
  awesome_count: number;
  has_user_awesomed: boolean;
  remix_of: Dweet | null;
  comments: DweetComment[];
  remixes: number[];
}

export interface Stats {
  dweet_count: number;
  awesome_count: number;
}

export interface ApiList<T> {
  next: string | null;
  previous: string | null;
  count: number;
  results: T[];
}

// The API is used with a token only. Cookies are left out on purpose: a session
// cookie from the old Django frontend would switch the API to session
// authentication, which rejects requests that have no CSRF token.
const credentials: RequestCredentials = 'omit';

async function get(path: string) {
  const token = storage.getItem('token');
  const response = await fetch(import.meta.env.REACT_APP_API_BASE_URL + path, {
    credentials,
    headers: {
      Accept: 'application/json',
      ...(token ? { Authorization: 'token ' + token } : {}),
    },
  });
  if (token && response.status === 401) {
    storage.removeItem('token');
  }
  if (!response.ok) {
    throw await response.json();
  }
  return await response.json();
}

async function post(path: string, options: { data?: any }) {
  const token = storage.getItem('token');
  const response = await fetch(import.meta.env.REACT_APP_API_BASE_URL + path, {
    credentials,
    method: 'post',
    body: JSON.stringify(options.data),
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: 'token ' + token } : {}),
    },
  });
  if (token && response.status === 401) {
    storage.removeItem('token');
  }
  if (!response.ok) {
    throw await response.json();
  }
  return await response.json();
}

async function del(path: string) {
  const token = storage.getItem('token');
  const response = await fetch(import.meta.env.REACT_APP_API_BASE_URL + path, {
    credentials,
    method: 'delete',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      ...(token ? { Authorization: 'token ' + token } : {}),
    },
  });
  if (token && response.status === 401) {
    storage.removeItem('token');
  }
  if (!response.ok) {
    throw await response.json();
  }
  return await response;
}

export interface MonthlyTheme {
  month: string;
  hashtag: string;
}

export async function getThemes(): Promise<{
  current: MonthlyTheme | null;
  past: MonthlyTheme[];
}> {
  return get('themes/');
}

export interface HashtagCount {
  name: string;
  dweet_count: number;
}

// The most used hashtags that start with the prefix. Sent without the token
// and other headers, so that the browser can cache it and needs no preflight.
export async function getHashtags(prefix: string): Promise<HashtagCount[]> {
  const response = await fetch(
    import.meta.env.REACT_APP_API_BASE_URL +
      'hashtags/?prefix=' +
      encodeURIComponent(prefix),
    { credentials }
  );
  if (!response.ok) {
    throw new Error('Hashtag lookup failed: ' + response.status);
  }
  const hashtags = await response.json();
  if (!Array.isArray(hashtags)) {
    throw new Error('Hashtag lookup failed');
  }
  return hashtags;
}

export async function getDweets(
  order_by: string,
  hashtag: string,
  username: string,
  page: number,
  period: 'week' | 'month' | 'year' | 'all',
  awesomed_by: string = '',
  search: string = ''
): Promise<ApiList<Dweet>> {
  const now = new Date();
  let posted_after = '';
  if (period === 'week') {
    posted_after = new Date(+now - 7 * 24 * 60 * 60 * 1000).toISOString();
  }
  if (period === 'month') {
    posted_after = new Date(+now - 30 * 24 * 60 * 60 * 1000).toISOString();
  }
  if (period === 'year') {
    posted_after = new Date(+now - 365 * 24 * 60 * 60 * 1000).toISOString();
  }
  return get(
    `dweets/?offset=${page * 10}&username=${encodeURIComponent(
      username
    )}&order_by=${encodeURIComponent(order_by)}&hashtag=${encodeURIComponent(
      hashtag
    )}&posted_after=${encodeURIComponent(
      posted_after
    )}&awesomed_by=${encodeURIComponent(
      awesomed_by
    )}&search=${encodeURIComponent(search)}`
  );
}

export async function getDweet(id: number): Promise<Dweet> {
  return get('dweets/' + id + '/');
}

export async function getComments(id: number): Promise<ApiList<DweetComment>> {
  return get('comments/?page_size=999999&reply_to=' + id);
}

export async function setLike(id: number, like: boolean): Promise<Dweet> {
  return post(`dweets/${id}/set_like/`, {
    data: {
      like,
    },
  });
}

export async function deleteDweet(id: number) {
  return del(`dweets/${id}`);
}

export async function deleteComment(id: number) {
  return del(`comments/${id}`);
}

export async function login(
  username: string,
  password: string
): Promise<{ token: string }> {
  return post('api-token-auth/', { data: { username, password } });
}

const SESSION_HANDOVER_KEY = 'sessionHandoverDone';

// Someone who logged in on the old Django frontend has a session cookie but no
// API token. When the API is on our own origin, ask it once for the token that
// belongs to that session, so they stay logged in. It is only tried once per
// browser: otherwise logging out here would be undone on the next page load.
export async function takeOverDjangoSession(): Promise<LoggedInUser | null> {
  if (
    storage.getItem('token') ||
    storage.getItem(SESSION_HANDOVER_KEY)
  ) {
    return null;
  }
  const url = new URL(
    import.meta.env.REACT_APP_API_BASE_URL + 'session-token/',
    window.location.href
  );
  if (url.origin !== window.location.origin) {
    // The cookie is never sent to another origin
    return null;
  }
  let response;
  try {
    response = await fetch(url.href, {
      credentials: 'same-origin',
      headers: { Accept: 'application/json' },
    });
  } catch {
    // Network error: try again on the next visit
    return null;
  }
  storage.setItem(SESSION_HANDOVER_KEY, '1');
  if (!response.ok) {
    return null;
  }
  const data = await response.json();
  storage.setItem('token', data.token);
  const user = await getLoggedInUser();
  storage.setItem('user', JSON.stringify(user));
  return user;
}

export async function register(
  username: string,
  email: string,
  password: string,
  password2: string
) {
  return post('users/', {
    data: {
      username: username,
      email: email,
      password: password,
      password2: password2,
    },
  });
}

export async function getLoggedInUser(): Promise<LoggedInUser> {
  return get('users/me/');
}

export async function getUser(id: string): Promise<User> {
  return get('users/' + id + '/');
}

export async function getStats(id: string): Promise<Stats> {
  return get(`users/${id}/stats/`);
}

export async function addComment(
  dweetId: number,
  text: string
): Promise<Dweet> {
  return post(`dweets/${dweetId}/add_comment/`, {
    data: {
      text: text,
    },
  });
}

export async function reportDweet(dweetId: number) {
  return post(`dweets/${dweetId}/report/`, {
    data: {},
  });
}

export async function reportComment(commentId: number) {
  return post(`comments/${commentId}/report/`, {
    data: {},
  });
}

export interface Notification {
  id: number;
  kind:
    | 'comment'
    | 'mention'
    | 'remix'
    | 'followed_comment'
    | 'followed_remix'
    | 'awesome';
  // Nobody for the kind 'awesome': it only says how many the dweet gained
  actor: { username: string; avatar: string } | null;
  awesomes?: number;
  dweet_id: number;
  // The dweet to unfollow to get no more notifications like this one. Missing
  // for a mention, and from a server without subscriptions.
  followed_dweet_id?: number | null;
  comment_id: number | null;
  // The start of the comment, when there is one
  text: string;
  created: string;
  read: boolean;
}

// Following a dweet means being told of new comments on it and remixes of it
export async function setDweetFollowed(dweetId: number, followed: boolean) {
  return post('notifications/' + (followed ? 'follow' : 'unfollow') + '/', {
    data: { dweet_id: dweetId },
  });
}

export async function getUnreadNotificationCount(): Promise<{
  unread_count: number;
}> {
  return get('notifications/unread_count/');
}

export async function getNotifications(): Promise<{
  unread_count: number;
  results: Notification[];
}> {
  return get('notifications/');
}

// Marks as read the notifications up to and including upTo, or only the one with this id
export async function markNotificationsRead(which: {
  upTo?: number;
  id?: number;
}): Promise<{ unread_count: number }> {
  return post('notifications/mark_read/', {
    data: { up_to: which.upTo, id: which.id },
  });
}

// Deletes the notifications up to and including this one
export async function clearNotifications(
  upTo: number
): Promise<{ unread_count: number }> {
  return post('notifications/clear/', { data: { up_to: upTo } });
}

export async function deleteNotification(
  id: number
): Promise<{ unread_count: number }> {
  return (await del(`notifications/${id}/`)).json();
}

export type NotificationEmail = 'none' | 'instantly' | 'daily' | 'weekly';

export type Newsletter = 'none' | 'daily' | 'weekly' | 'monthly';

export interface NotificationSettings {
  email: NotificationEmail;
  has_email: boolean;
  // Nothing is mailed until the user follows the link in an email to them
  email_confirmed: boolean;
  // Whether to be told of awesomes. Missing from a server without them.
  awesomes?: boolean;
  // How often to get the top new dweets by email. Missing from an older server.
  newsletter?: Newsletter;
  // A push notification for every new dweet. Missing from an older server.
  new_dweets_push?: boolean;
  // Missing when the server cannot send push notifications
  push_public_key: string | null;
}

export async function getNotificationSettings(): Promise<NotificationSettings> {
  return get('notifications/settings/');
}

export async function setNotificationEmail(
  email: NotificationEmail
): Promise<NotificationSettings> {
  return post('notifications/settings/', { data: { email } });
}

export async function setAwesomeNotifications(
  awesomes: boolean
): Promise<NotificationSettings> {
  return post('notifications/settings/', { data: { awesomes } });
}

// Changes the settings given and leaves the others as they are
export async function changeNotificationSettings(data: {
  email?: NotificationEmail;
  newsletter?: Newsletter;
  new_dweets_push?: boolean;
}): Promise<NotificationSettings> {
  return post('notifications/settings/', { data });
}

// What the browser hands out when it subscribes to push notifications
export async function subscribeToPush(subscription: PushSubscriptionJSON) {
  return post('notifications/push/subscribe/', { data: subscription });
}

export async function unsubscribeFromPush(endpoint: string) {
  return post('notifications/push/unsubscribe/', { data: { endpoint } });
}

export async function postDweet(
  code: string,
  comment?: string,
  remix_of?: number
) {
  return post(`dweets/`, {
    data: {
      code,
      'first-comment': comment,
      remix_of: remix_of,
    },
  });
}

export async function setPassword(old_password: string, new_password: string) {
  return post(`users/me/set_password/`, {
    data: {
      old_password,
      new_password,
    },
  });
}

export async function setEmail(email: string) {
  return post(`users/me/set_email/`, {
    data: {
      email,
    },
  });
}
