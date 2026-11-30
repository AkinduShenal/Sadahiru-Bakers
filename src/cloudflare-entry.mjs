import app from '../dist/server/index.js';

const encoder = new TextEncoder();
const challenge = encoder.encode('sadahiru-bakers-owner-login-v1');
const realm = 'Basic realm="Sadahiru Bakers", charset="UTF-8"';
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'Vary': 'Authorization',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
};

function error(message, status, authenticate = false) {
  return new Response(JSON.stringify({error: message}), {
    status,
    headers: {
      ...privateHeaders,
      'Content-Type': 'application/json; charset=utf-8',
      ...(authenticate ? {'WWW-Authenticate': realm} : {}),
    },
  });
}

function credentials(request) {
  const header = request.headers.get('authorization') || '';
  if (header.length > 1024) return null;
  const match = /^Basic ([A-Za-z0-9+/]+={0,2})$/i.exec(header);
  if (!match) return null;
  try {
    return new TextDecoder('utf-8', {fatal: true}).decode(
      Uint8Array.from(atob(match[1]), character => character.charCodeAt(0)),
    );
  } catch {
    return null;
  }
}

async function keyFor(value, usages) {
  return crypto.subtle.importKey(
    'raw', encoder.encode(value), {name: 'HMAC', hash: 'SHA-256'}, false, usages,
  );
}

async function authenticated(supplied, password) {
  // Let native HMAC verification compare credentials in constant time.
  // The password is a generated high-entropy Cloudflare Secret, not a user hash.
  const candidateKey = await keyFor(supplied, ['sign']);
  const signature = await crypto.subtle.sign('HMAC', candidateKey, challenge);
  const expectedKey = await keyFor(`owner:${password}`, ['verify']);
  return crypto.subtle.verify('HMAC', expectedKey, signature, challenge);
}

export default {
  async fetch(request, env) {
    if (new URL(request.url).protocol !== 'https:') {
      return error('Open this dashboard using HTTPS.', 426);
    }
    const password = env.BAKERY_OWNER_PASSWORD;
    if (typeof password !== 'string' || !/^[A-Za-z0-9+/_=-]{32,128}$/.test(password)) {
      return error('Owner login is not configured. Set the BAKERY_OWNER_PASSWORD secret in Cloudflare.', 503);
    }
    const supplied = credentials(request);
    if (!supplied || !(await authenticated(supplied, password))) {
      return error('Sign in with your bakery owner username and password.', 401, true);
    }

    // Only this authenticated entry point can assert the owner identity.
    // Never trust public identity headers or the LOCAL_DEV environment flag.
    const headers = new Headers(request.headers);
    headers.delete('authorization');
    headers.set('oai-authenticated-user-id', 'cloudflare-owner');
    headers.set('oai-authenticated-user-email', 'Owner');
    const response = await app.fetch(new Request(request, {headers}), {DB: env.DB});
    const responseHeaders = new Headers(response.headers);
    for (const [name, value] of Object.entries(privateHeaders)) responseHeaders.set(name, value);
    return new Response(response.body, {status: response.status, headers: responseHeaders});
  },
};
