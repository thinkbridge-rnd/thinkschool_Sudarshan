// Forwards /api requests to QuotesAPI and proves that they came through this
// gateway, with a managed identity token. The user's own token travels in
// Authorization, unchanged; QuotesAPI still decides what that user may do.

export const GATEWAY_HEADER = 'x-gateway-authorization';

// Only these API areas are reachable. The host is fixed by configuration, so
// a request can never choose where it is sent.
const ALLOWED_PATH = /^\/api\/(auth|quotes|collections)(\/|$)/;

// Allowlists. Everything else is dropped, including any
// x-gateway-authorization the client sent: that header is only ever set below.
const REQUEST_HEADERS = ['accept', 'authorization', 'content-type'];
const RESPONSE_HEADERS = ['content-type', 'location', 'retry-after', 'www-authenticate'];

// The database pauses when idle and can take most of a minute to wake up.
const TIMEOUT_MS = 90_000;

/**
 * @param {{ upstream: string, getToken: () => Promise<string>, fetch?: typeof fetch }} options
 */
export function createGateway({ upstream, getToken, fetch = globalThis.fetch }) {
  const base = new URL(upstream);
  if (base.protocol !== 'https:') throw new Error('The QuotesAPI URL must use https.');

  return async function handle(request, context) {
    const { pathname, search } = new URL(request.url);
    if (!ALLOWED_PATH.test(pathname)) return problem(404, 'Not Found');

    const headers = new Headers();
    for (const name of REQUEST_HEADERS) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }

    try {
      headers.set(GATEWAY_HEADER, `Bearer ${await getToken()}`);
    } catch (err) {
      context.error('Could not get a managed identity token', err);
      return problem(502, 'Bad Gateway');
    }

    const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
    try {
      const response = await fetch(new URL(pathname + search, base), {
        method: request.method,
        headers,
        body: hasBody ? await request.arrayBuffer() : undefined,
        redirect: 'manual',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });

      const responseHeaders = {};
      for (const name of RESPONSE_HEADERS) {
        const value = response.headers.get(name);
        if (value) responseHeaders[name] = value;
      }
      const body = new Uint8Array(await response.arrayBuffer());
      return {
        status: response.status,
        headers: responseHeaders,
        // 204 and 304 must not carry a body.
        body: body.length ? body : undefined,
      };
    } catch (err) {
      context.error('QuotesAPI request failed', err);
      return err?.name === 'TimeoutError'
        ? problem(504, 'Gateway Timeout')
        : problem(502, 'Bad Gateway');
    }
  };
}

function problem(status, title) {
  return {
    status,
    headers: { 'content-type': 'application/problem+json' },
    body: JSON.stringify({ status, title }),
  };
}
