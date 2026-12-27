// The browser's localStorage, or a stand-in when the browser refuses access to
// it. Browsers do that when all cookies are blocked, and then even reading
// window.localStorage throws. The stand-in lasts until the page is closed, so
// the site works, but a login or a setting is forgotten on the next visit.

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function memoryStorage(): KeyValueStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => (values.has(key) ? values.get(key)! : null),
    setItem: (key, value) => {
      values.set(key, String(value));
    },
    removeItem: (key) => {
      values.delete(key);
    },
  };
}

function browserStorage(): KeyValueStorage | null {
  try {
    const probe = 'dwitter:storage-test';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return window.localStorage;
  } catch (e) {
    return null;
  }
}

export const storage: KeyValueStorage = browserStorage() || memoryStorage();
