import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getDweets, takeOverDjangoSession } from './api';

const user = { id: 1, username: 'me', avatar: '', email: '', is_staff: false };

const json = (data: any, status = 200) =>
  new Response(JSON.stringify(data), { status });

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  localStorage.clear();
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const sameOriginApi = () =>
  vi.stubEnv('REACT_APP_API_BASE_URL', window.location.origin + '/apiv2beta/');

test('API requests never send cookies', async () => {
  fetchMock.mockResolvedValue(json({ results: [] }));
  await getDweets('-hotness', '', '', 0, 'all');
  expect(fetchMock.mock.calls[0][1].credentials).toBe('omit');
});

test('the awesomed feed asks for dweets awesomed by the user', async () => {
  fetchMock.mockResolvedValue(json({ results: [] }));
  await getDweets('-posted', '', '', 0, 'all', 'some user');
  const url = fetchMock.mock.calls[0][0] as string;
  expect(url).toContain('awesomed_by=some%20user');
  expect(url).toContain('username=&');
});

test('a Django session is taken over once', async () => {
  sameOriginApi();
  fetchMock
    .mockResolvedValueOnce(json({ token: 'abc' }))
    .mockResolvedValueOnce(json(user));

  expect(await takeOverDjangoSession()).toEqual(user);

  const [url, options] = fetchMock.mock.calls[0];
  expect(url).toBe(window.location.origin + '/apiv2beta/session-token/');
  expect(options.credentials).toBe('same-origin');
  expect(localStorage.getItem('token')).toBe('abc');
  expect(JSON.parse(localStorage.getItem('user')!)).toEqual(user);

  // Logging out must not be undone by the cookie
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  expect(await takeOverDjangoSession()).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('no Django session: stay logged out and do not ask again', async () => {
  sameOriginApi();
  fetchMock.mockResolvedValueOnce(json({ detail: 'no' }, 403));

  expect(await takeOverDjangoSession()).toBeNull();
  expect(localStorage.getItem('token')).toBeNull();

  expect(await takeOverDjangoSession()).toBeNull();
  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test('a network error is retried on the next visit', async () => {
  sameOriginApi();
  fetchMock.mockRejectedValueOnce(new TypeError('offline'));
  expect(await takeOverDjangoSession()).toBeNull();

  fetchMock.mockResolvedValueOnce(json({ detail: 'no' }, 403));
  await takeOverDjangoSession();
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('nothing is asked when already logged in', async () => {
  sameOriginApi();
  localStorage.setItem('token', 'abc');
  expect(await takeOverDjangoSession()).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});

test('nothing is asked when the API is on another origin', async () => {
  vi.stubEnv('REACT_APP_API_BASE_URL', 'https://api.example.com/apiv2beta/');
  expect(await takeOverDjangoSession()).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});
