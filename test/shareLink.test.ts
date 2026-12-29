import { describe, expect, it } from 'vitest';
import { parseShareLink } from '../app/composables/useSharedElections';

const KEY = 'Zm9vYmFyYmF6cXV4cXV1eA';

describe('parseShareLink', () => {
  it('finds the id and key, with or without a query or surrounding text', () => {
    const expected = { id: 'abc123', key: KEY };
    expect(
      parseShareLink(`https://x.example/shared/abc123#key=${KEY}`),
    ).toEqual(expected);
    expect(
      parseShareLink(
        `See https://x.example/shared/abc123/?method=irv#key=${KEY} \n`,
      ),
    ).toEqual(expected);
    expect(parseShareLink(`/shared/abc123#a=b&key=${KEY}&c=d`)).toEqual(
      expected,
    );
  });

  it('is null when the id or key is missing', () => {
    for (const text of [
      '',
      KEY,
      'https://x.example/shared/abc123',
      `https://x.example/elections/abc#key=${KEY}`,
      'https://x.example/shared/abc123#key=',
    ]) {
      expect(parseShareLink(text)).toBeNull();
    }
  });
});
