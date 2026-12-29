import { describe, expect, it } from 'vitest';
import {
  exportShareKey,
  fromBase64Url,
  generateShareKey,
  importShareKey,
  openJson,
  sealJson,
  toBase64Url,
} from '../app/utils/encryption';
import { sampleBallots } from '../app/utils/sampleBallots';
import { scrubShareKeyScript } from '../app/utils/scrubShareKeyScript';
import {
  checkPayload,
  keyFromPastedText,
} from '../app/composables/useSharedElections';

describe('encryption', () => {
  it('round-trips through an exported key', async () => {
    const key = await generateShareKey();
    const text = await exportShareKey(key);
    expect(text).toMatch(/^[A-Za-z0-9_-]{22}$/); // 128 bits
    const value = { name: 'Test', ballotsText: 'A,B,C\nB=C,A' };
    const sealed = await sealJson(key, value, 'doc1');
    expect(await openJson(await importShareKey(text), sealed, 'doc1')).toEqual(
      value,
    );
  });

  it('fails with the wrong key, the wrong id, or changed bytes', async () => {
    const key = await generateShareKey();
    const sealed = await sealJson(key, { x: 1 }, 'doc1');
    await expect(
      openJson(await generateShareKey(), sealed, 'doc1'),
    ).rejects.toThrow(/decrypt/);
    await expect(openJson(key, sealed, 'doc2')).rejects.toThrow(/decrypt/);
    const tampered = { ...sealed, ciphertext: sealed.ciphertext.slice() };
    tampered.ciphertext[0]! ^= 1;
    await expect(openJson(key, tampered, 'doc1')).rejects.toThrow(/decrypt/);
  });

  it('uses a fresh IV each time', async () => {
    const key = await generateShareKey();
    const a = await sealJson(key, 'same', 'id');
    const b = await sealJson(key, 'same', 'id');
    expect(toBase64Url(a.iv)).not.toEqual(toBase64Url(b.iv));
  });

  it('compresses a large election well below the Firestore limit', async () => {
    const ballotsText = sampleBallots(2000, 20);
    const sealed = await sealJson(
      await generateShareKey(),
      { ballotsText },
      'id',
    );
    expect(sealed.ciphertext.length).toBeLessThan(ballotsText.length / 2);
  });

  it('rejects keys of the wrong length before trying them', async () => {
    const good = await exportShareKey(await generateShareKey());
    await expect(importShareKey(good.slice(0, -1))).rejects.toThrow(
      /right length/,
    );
    await expect(importShareKey(good + 'AA')).rejects.toThrow(/right length/);
    await expect(importShareKey('')).rejects.toThrow(/right length/);
    // A 256-bit key would be a valid AES key, but isn't one of ours.
    await expect(
      importShareKey(toBase64Url(new Uint8Array(32))),
    ).rejects.toThrow(/right length/);
    await expect(importShareKey(`  ${good}\n`)).resolves.toBeDefined();
  });

  it('base64url round-trips and rejects junk', () => {
    const bytes = Uint8Array.from({ length: 256 }, (_, i) => i);
    expect(fromBase64Url(toBase64Url(bytes))).toEqual(bytes);
    expect(() => fromBase64Url('abc+/=')).toThrow();
  });
});

describe('scrubShareKeyScript', () => {
  function run(href: string) {
    const url = new URL(href);
    const location = {
      get hash() {
        return url.hash;
      },
      get pathname() {
        return url.pathname;
      },
      get search() {
        return url.search;
      },
    };
    const window: Record<string, unknown> = {};
    const history = {
      state: null,
      replaceState: (_s: unknown, _t: string, next: string) => {
        url.href = new URL(next, url).href;
      },
    };
    new Function('window', 'location', 'history', scrubShareKeyScript)(
      window,
      location,
      history,
    );
    return {
      href: url.href,
      key: window.__ballotariumShareKey,
      beforeSend: window.__ballotariumUmamiBeforeSend as (
        t: string,
        p: object,
      ) => object,
    };
  }

  it('moves the key out of the URL', () => {
    const r = run('https://x.test/shared/abc?q=1#key=SECRET');
    expect(r.key).toBe('SECRET');
    expect(r.href).toBe('https://x.test/shared/abc?q=1');
  });

  it('keeps other fragment parts', () => {
    const r = run('https://x.test/shared/abc#a=1&key=SECRET&b=2');
    expect(r.key).toBe('SECRET');
    expect(r.href).toBe('https://x.test/shared/abc#a=1&b=2');
  });

  it('leaves URLs without a key alone', () => {
    const r = run('https://x.test/elections/1#top');
    expect(r.key).toBeUndefined();
    expect(r.href).toBe('https://x.test/elections/1#top');
  });

  it('strips keys from analytics payloads', () => {
    const { beforeSend } = run('https://x.test/');
    expect(
      beforeSend('event', {
        url: '/shared/abc#key=SECRET',
        referrer: 'https://x.test/shared/abc#key=SECRET',
        title: 'T',
      }),
    ).toEqual({
      url: '/shared/abc',
      referrer: 'https://x.test/shared/abc',
      title: 'T',
    });
  });
});

describe('keyFromPastedText', () => {
  it('takes the key from a full link, a fragment, or a bare key', () => {
    expect(keyFromPastedText(' https://x.test/shared/abc#key=K_-1 ')).toBe(
      'K_-1',
    );
    expect(keyFromPastedText('https://x.test/shared/abc#a=1&key=K2&b=3')).toBe(
      'K2',
    );
    expect(keyFromPastedText('#key=K3')).toBe('K3');
    expect(keyFromPastedText('K4')).toBe('K4');
  });

  it('does not throw on malformed escapes', () => {
    expect(keyFromPastedText('https://x.test/shared/abc#key=%E0%A4%A')).toBe(
      '%E0%A4%A',
    );
  });
});

describe('checkPayload', () => {
  it('accepts a well-formed payload and drops extra fields', () => {
    expect(
      checkPayload({ v: 1, name: 'N', ballotsText: 'A,B', extra: 1 } as never),
    ).toEqual({ name: 'N', ballotsText: 'A,B' });
  });

  it('rejects other versions and malformed payloads', () => {
    expect(() =>
      checkPayload({ v: 2 as never, name: 'N', ballotsText: '' }),
    ).toThrow(/newer version/);
    expect(() => checkPayload(null)).toThrow(/damaged/);
    expect(() => checkPayload('x' as never)).toThrow(/damaged/);
    expect(() =>
      checkPayload({ v: 1, name: 'N', ballotsText: 42 as never }),
    ).toThrow(/damaged/);
    expect(() => checkPayload({ v: 1, ballotsText: '' })).toThrow(/damaged/);
  });
});
