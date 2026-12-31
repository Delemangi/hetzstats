import { decrypt } from 'http_ece';
import { createECDH, createPublicKey, randomBytes, verify } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import {
  encryptPayload,
  fromBase64Url,
  isPushEndpoint,
  publicKeyOf,
  toBase64Url,
  vapidHeader,
} from '../../workers/push/web-push.ts';

const ENDPOINT = 'https://fcm.googleapis.com/fcm/send/abc';
const NOW = 1_800_000_000;
const TOKEN = /^vapid t=(?<token>[^,]+), k=(?<key>.+)$/u;

// A fresh key for every run, in the form the worker stores it.
const makeKey = async () => {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDSA', namedCurve: 'P-256' },
    true,
    ['sign'],
  );

  return JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey));
};

describe('encryptPayload', () => {
  it('can be read by the browser it was made for', async () => {
    const browser = createECDH('prime256v1');
    const auth = randomBytes(16);

    browser.generateKeys();

    const sealed = await encryptPayload(
      {
        auth: toBase64Url(auth),
        p256dh: toBase64Url(browser.getPublicKey()),
      },
      'A server was listed',
    );
    const opened = decrypt(Buffer.from(sealed), {
      authSecret: auth,
      privateKey: browser,
      version: 'aes128gcm',
    });

    expect(opened.toString()).toBe('A server was listed');
  });
});

describe('vapidHeader', () => {
  it('signs a token for the push service that holds the address', async () => {
    const stored = await makeKey();
    const header = await vapidHeader(stored, ENDPOINT, NOW);
    const { key = '', token = '' } = TOKEN.exec(header)?.groups ?? {};
    const [head = '', claims = '', signature = ''] = token.split('.', 3);
    const { x, y } = JSON.parse(stored) as { x: string; y: string };

    expect(key).toBe(publicKeyOf(stored));
    expect(
      JSON.parse(new TextDecoder().decode(fromBase64Url(claims))),
    ).toMatchObject({ aud: 'https://fcm.googleapis.com', exp: NOW + 43_200 });
    expect(
      verify(
        'sha256',
        Buffer.from(`${head}.${claims}`),
        {
          dsaEncoding: 'ieee-p1363',
          key: createPublicKey({
            format: 'jwk',
            key: { crv: 'P-256', kty: 'EC', x, y },
          }),
        },
        fromBase64Url(signature),
      ),
    ).toBe(true);
  });
});

describe('publicKeyOf', () => {
  it('is null when no key is set up', () => {
    expect(publicKeyOf()).toBeNull();
    expect(publicKeyOf('not a key')).toBeNull();
  });
});

describe('isPushEndpoint', () => {
  it('accepts the push services of browsers only', () => {
    expect(isPushEndpoint(ENDPOINT)).toBe(true);
    expect(isPushEndpoint('https://web.push.apple.com/abc')).toBe(true);
    expect(isPushEndpoint('https://db5p.notify.windows.com/w/?token=a')).toBe(
      true,
    );
    expect(isPushEndpoint(ENDPOINT.replace('https:', 'http:'))).toBe(false);
    expect(isPushEndpoint('https://example.com/fcm.googleapis.com')).toBe(
      false,
    );
    expect(isPushEndpoint('https://evilnotify.windows.com.example.org/')).toBe(
      false,
    );
    expect(isPushEndpoint('nonsense')).toBe(false);
  });
});
