import { describe, expect, it } from 'vitest';
import { decodeText } from '../app/utils/readBallotsFile';

describe('decodeText', () => {
  it('reads UTF-8, with or without a byte order mark', () => {
    const expected = { text: 'José,Zoë', guess: false };
    expect(decodeText(new TextEncoder().encode('José,Zoë'))).toEqual(expected);
    expect(decodeText(new TextEncoder().encode('\uFEFFJosé,Zoë'))).toEqual(
      expected,
    );
  });

  it('reads UTF-16 with a byte order mark', () => {
    const little = new Uint8Array(Buffer.from('\uFEFFJosé', 'utf16le'));
    const big = new Uint8Array(Buffer.from('\uFEFFJosé', 'utf16le').swap16());
    expect(decodeText(little)).toEqual({ text: 'José', guess: false });
    expect(decodeText(big)).toEqual({ text: 'José', guess: false });
  });

  it('falls back to Windows-1252, and says so', () => {
    const bytes = new Uint8Array(Buffer.from('José,Zoë', 'latin1'));
    expect(decodeText(bytes)).toEqual({ text: 'José,Zoë', guess: true });
  });
});
