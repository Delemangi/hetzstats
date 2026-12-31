// Web Push without a library: a VAPID token (RFC 8292) and a message
// encrypted for one browser (RFC 8291, aes128gcm).

const SUBJECT = 'https://hetzstats.com';
const TOKEN_SECONDS = 43_200;
const RECORD_SIZE = 4_096;
const KEY_BITS = 128;
const NONCE_BITS = 96;
const SECRET_BITS = 256;
const SALT_BYTES = 16;
const UNCOMPRESSED = 4;
const LAST_RECORD = 2;
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

const encoder = new TextEncoder();

type Bytes = Uint8Array<ArrayBuffer>;

export const toBase64Url = (bytes: ArrayBuffer | Uint8Array) =>
  new Uint8Array(bytes).toBase64({ alphabet: 'base64url', omitPadding: true });

export const fromBase64Url = (text: string): Bytes =>
  Uint8Array.fromBase64(text, { alphabet: 'base64url' });

const join = (...parts: Uint8Array[]) => {
  const all = new Uint8Array(
    parts.reduce((total, part) => total + part.length, 0),
  );
  let offset = 0;

  for (const part of parts) {
    all.set(part, offset);
    offset += part.length;
  }

  return all;
};

type Jwk = { d: string; x: string; y: string };

const parseKey = (stored: string): Jwk | null => {
  try {
    const key = JSON.parse(stored) as Partial<Jwk>;

    return typeof key.d === 'string' &&
      typeof key.x === 'string' &&
      typeof key.y === 'string'
      ? { d: key.d, x: key.x, y: key.y }
      : null;
  } catch {
    return null;
  }
};

// The public half of the stored key, as browsers want it. Null when alerts
// are not set up.
export const publicKeyOf = (stored = '') => {
  const key = parseKey(stored);

  return key === null
    ? null
    : toBase64Url(
        join(
          Uint8Array.of(UNCOMPRESSED),
          fromBase64Url(key.x),
          fromBase64Url(key.y),
        ),
      );
};

// Empty when alerts are not set up, as in tests and local previews.
export const storedKey = (env: { VAPID_KEY?: string }) => env.VAPID_KEY ?? '';

// Proves to the push service that the message comes from this site.
export const vapidHeader = async (
  stored: string,
  endpoint: string,
  now: number,
) => {
  const key = parseKey(stored);

  if (key === null) {
    throw new Error('The push key is not a P-256 key');
  }

  const signing = await crypto.subtle.importKey(
    'jwk',
    { ...key, crv: 'P-256', kty: 'EC' },
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['sign'],
  );
  const part = (value: object) =>
    toBase64Url(encoder.encode(JSON.stringify(value)));
  const unsigned = `${part({ alg: 'ES256', typ: 'JWT' })}.${part({
    aud: new URL(endpoint).origin,
    exp: now + TOKEN_SECONDS,
    sub: SUBJECT,
  })}`;
  const signature = await crypto.subtle.sign(
    { hash: 'SHA-256', name: 'ECDSA' },
    signing,
    encoder.encode(unsigned),
  );

  return `vapid t=${unsigned}.${toBase64Url(signature)}, k=${publicKeyOf(stored) ?? ''}`;
};

const derive = async (
  secret: ArrayBuffer | Bytes,
  salt: Bytes,
  info: Bytes,
  bits: number,
) =>
  new Uint8Array(
    await crypto.subtle.deriveBits(
      { hash: 'SHA-256', info, name: 'HKDF', salt },
      await crypto.subtle.importKey('raw', secret, 'HKDF', false, [
        'deriveBits',
      ]),
      bits,
    ),
  );

export type PushTarget = { auth: string; endpoint: string; p256dh: string };

// Only the browser that owns the keys can read the result.
export const encryptPayload = async (
  target: Pick<PushTarget, 'auth' | 'p256dh'>,
  text: string,
) => {
  const theirs = fromBase64Url(target.p256dh);
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  const ours = new Uint8Array(
    await crypto.subtle.exportKey('raw', pair.publicKey),
  );
  const shared = await crypto.subtle.deriveBits(
    {
      name: 'ECDH',
      public: await crypto.subtle.importKey('raw', theirs, CURVE, false, []),
    },
    pair.privateKey,
    SECRET_BITS,
  );
  const input = await derive(
    shared,
    fromBase64Url(target.auth),
    join(encoder.encode('WebPush: info\0'), theirs, ours),
    SECRET_BITS,
  );
  const salt = crypto.getRandomValues(new Uint8Array(SALT_BYTES));
  const [key, nonce] = await Promise.all([
    derive(
      input,
      salt,
      encoder.encode('Content-Encoding: aes128gcm\0'),
      KEY_BITS,
    ),
    derive(
      input,
      salt,
      encoder.encode('Content-Encoding: nonce\0'),
      NONCE_BITS,
    ),
  ]);
  const sealed = await crypto.subtle.encrypt(
    { iv: nonce, name: 'AES-GCM' },
    await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']),
    join(encoder.encode(text), Uint8Array.of(LAST_RECORD)),
  );
  const size = new Uint8Array(4);

  new DataView(size.buffer).setUint32(0, RECORD_SIZE);

  return join(
    salt,
    size,
    Uint8Array.of(ours.length),
    ours,
    new Uint8Array(sealed),
  );
};

const TTL_SECONDS = 900;

// Sends one notification. The answer says whether the browser still listens.
export const sendPush = async (
  stored: string,
  target: PushTarget,
  message: object,
  now: number,
) =>
  fetch(target.endpoint, {
    body: await encryptPayload(target, JSON.stringify(message)),
    headers: {
      Authorization: await vapidHeader(stored, target.endpoint, now),
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      // A bargain is gone in minutes, so a late notification is worthless.
      TTL: String(TTL_SECONDS),
      Urgency: 'high',
    },
    method: 'POST',
  });

const PUSH_HOSTS = [
  'fcm.googleapis.com',
  'updates.push.services.mozilla.com',
  'web.push.apple.com',
  '.notify.windows.com',
  '.push.apple.com',
];

// Messages go to the browser makers' push services and nowhere else.
export const isPushEndpoint = (endpoint: string) => {
  const url = URL.parse(endpoint);

  return (
    url?.protocol === 'https:' &&
    PUSH_HOSTS.some((host) =>
      host.startsWith('.')
        ? url.hostname.endsWith(host)
        : url.hostname === host,
    )
  );
};
