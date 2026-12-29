/**
 * The text of a file. Mostly UTF-8, but Excel also saves CSV files in
 * Windows-1252 and text files in UTF-16. A file can't say it is Windows-1252,
 * so that one is a `guess`.
 */
export function decodeText(bytes: Uint8Array): {
  text: string;
  guess: boolean;
} {
  const [a, b] = bytes;
  if (a === 0xff && b === 0xfe)
    return { text: new TextDecoder('utf-16le').decode(bytes), guess: false };
  if (a === 0xfe && b === 0xff)
    return { text: new TextDecoder('utf-16be').decode(bytes), guess: false };
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return { text, guess: false };
  } catch {
    return { text: new TextDecoder('windows-1252').decode(bytes), guess: true };
  }
}

/**
 * The file just picked in a file input, or null if there is none. Empties the
 * input afterwards: browsers report no change when the same file is picked
 * again, so without that an edited file couldn't be loaded a second time.
 * `notice` is something to tell the person about the file, or empty.
 */
export async function readBallotsFile(
  event: Event,
): Promise<{ name: string; text: string; notice: string } | null> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return null;
  try {
    const { text, guess } = decodeText(
      new Uint8Array(await file.arrayBuffer()),
    );
    const notice = guess
      ? `${file.name} isn't saved as UTF-8, so it was read as Windows-1252. Check any names with accents.`
      : '';
    return { name: file.name, text, notice };
  } finally {
    input.value = '';
  }
}
