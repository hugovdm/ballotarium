/**
 * Client-side encryption for shared elections: AES-GCM with a 128-bit key,
 * through the browser's Web Crypto API. The key is created in the browser,
 * travels only in the share link's #fragment (which browsers never send to a
 * server), and is never stored or uploaded. The server only ever sees the
 * ciphertext and the IV.
 *
 * The plaintext is gzipped before encryption, because 2000 ballots is a few
 * hundred KB of text and a Firestore document is capped at 1 MiB.
 */

const KEY_BITS = 128;
const IV_BYTES = 12;

export interface Sealed {
  /** 96-bit random nonce, fresh for every encryption. */
  iv: Uint8Array;
  /** AES-GCM output: ciphertext followed by the 128-bit authentication tag. */
  ciphertext: Uint8Array;
}

function subtle(): SubtleCrypto {
  const s = globalThis.crypto?.subtle;
  if (!s)
    throw new Error(
      'Web Crypto is not available (it needs HTTPS or localhost).',
    );
  return s;
}

// Web Crypto wants an ArrayBuffer-backed view; this narrows the type for TS.
function buf(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return bytes as Uint8Array<ArrayBuffer>;
}

export async function generateShareKey(): Promise<CryptoKey> {
  // extractable, so it can be written into the share link.
  return subtle().generateKey({ name: 'AES-GCM', length: KEY_BITS }, true, [
    'encrypt',
    'decrypt',
  ]);
}

export async function exportShareKey(key: CryptoKey): Promise<string> {
  return toBase64Url(new Uint8Array(await subtle().exportKey('raw', key)));
}

export async function importShareKey(text: string): Promise<CryptoKey> {
  const t = text.trim();
  // 16 bytes are 22 base64url characters. Checking the text first also keeps
  // atob's cryptic errors for impossible lengths away from the user.
  if (t.length !== Math.ceil(((KEY_BITS / 8) * 4) / 3))
    throw new Error('This key is not the right length.');
  const raw = fromBase64Url(t);
  if (raw.length !== KEY_BITS / 8)
    throw new Error('This key is not the right length.');
  // Not extractable: once read from a link, the key can't be pulled back out.
  return subtle().importKey('raw', buf(raw), 'AES-GCM', false, ['decrypt']);
}

/**
 * Encrypts `value` as gzipped JSON. `context` is authenticated but not
 * encrypted (AES-GCM "additional data"): pass the document id, so ciphertext
 * copied to another document fails to decrypt.
 */
export async function sealJson(
  key: CryptoKey,
  value: unknown,
  context: string,
): Promise<Sealed> {
  const plain = await gzip(new TextEncoder().encode(JSON.stringify(value)));
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const ciphertext = new Uint8Array(
    await subtle().encrypt(
      {
        name: 'AES-GCM',
        iv,
        additionalData: new TextEncoder().encode(context),
      },
      key,
      buf(plain),
    ),
  );
  return { iv, ciphertext };
}

export async function openJson<T>(
  key: CryptoKey,
  sealed: Sealed,
  context: string,
): Promise<T> {
  let plain: ArrayBuffer;
  try {
    plain = await subtle().decrypt(
      {
        name: 'AES-GCM',
        iv: buf(sealed.iv),
        additionalData: new TextEncoder().encode(context),
      },
      key,
      buf(sealed.ciphertext),
    );
  } catch {
    throw new Error(
      'Could not decrypt: the key is wrong, or the data was changed.',
    );
  }
  return JSON.parse(
    new TextDecoder().decode(await gunzip(new Uint8Array(plain))),
  ) as T;
}

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array> {
  const out = new Blob([buf(bytes)]).stream().pipeThrough<Uint8Array>(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

const gzip = (b: Uint8Array) => pipe(b, new CompressionStream('gzip'));
const gunzip = (b: Uint8Array) => pipe(b, new DecompressionStream('gzip'));

export function toBase64Url(bytes: Uint8Array): string {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]*$/.test(text))
    throw new Error('This key has characters that a key never has.');
  const b64 =
    text.replace(/-/g, '+').replace(/_/g, '/') +
    '='.repeat((4 - (text.length % 4)) % 4);
  return Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
}
