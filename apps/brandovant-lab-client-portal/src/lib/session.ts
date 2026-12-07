const STORAGE_KEY = 'bvl_session_token';
let memoryToken: string | null = null;

export function readSessionToken() {
  if (typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) || memoryToken;
  } catch {
    return memoryToken;
  }
}

export function saveSessionToken(token: string | null) {
  if (typeof window === 'undefined') return;
  memoryToken = token;
  try {
    if (token) window.sessionStorage.setItem(STORAGE_KEY, token);
    else window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // A storage-restricted frame can still keep its session for this page.
  }
}

export function isEmbedded() {
  return typeof window !== 'undefined' && window.top !== window.self;
}

export function reloadSignIn() {
  saveSessionToken(null);
  const url = new URL(window.location.href);
  url.pathname = '/';
  url.hash = '';
  window.location.replace(url.href);
}

/** Only the app's own requests may carry its opaque, server-verified session. */
export async function portalFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  if (typeof window === 'undefined') return fetch(input, init);
  const url = new URL(input instanceof Request ? input.url : String(input), window.location.href);
  if (url.origin !== window.location.origin) return fetch(input, init);
  const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
  const token = readSessionToken();
  if (token) headers.set('x-bvl-session', token);
  const controller = new AbortController();
  const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(() => controller.abort(), 15_000);
  try {
    const response = await fetch(input, { ...init, headers, credentials: 'same-origin', redirect: token ? 'error' : init?.redirect, cache: token ? 'no-store' : init?.cache, signal: controller.signal });
    // Keep the deadline active until the server-function response is complete.
    const body = await response.arrayBuffer();
    return new Response([204, 205, 304].includes(response.status) ? null : body, { status: response.status, statusText: response.statusText, headers: response.headers });
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) {
      throw new Error('The request took too long. Please try again.');
    }
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', abort);
  }
}
