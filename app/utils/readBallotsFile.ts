/**
 * The file just picked in a file input, or null if there is none. Empties the
 * input afterwards: browsers report no change when the same file is picked
 * again, so without that an edited file couldn't be loaded a second time.
 */
export async function readBallotsFile(
  event: Event,
): Promise<{ name: string; text: string } | null> {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return null;
  try {
    return { name: file.name, text: await file.text() };
  } finally {
    input.value = '';
  }
}
