/**
 * Storage contract for elections. Pages and components never touch a storage
 * API directly: they go through `useElections()`, which hands out an
 * implementation of this interface. To move to Firebase (or anything else),
 * write another implementation and return it from `useElections()`.
 */

export interface ElectionSummary {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  /** Length of the ballot text, in characters. */
  size: number;
}

export interface Election extends ElectionSummary {
  /** The raw ballots, one per line. See utils/ballots.ts for the format. */
  ballotsText: string;
}

export interface ElectionInput {
  name: string;
  ballotsText: string;
}

export interface ElectionRepository {
  /** Every election, newest change first, without ballot text. */
  list(): Promise<ElectionSummary[]>;
  get(id: string): Promise<Election | null>;
  create(input: ElectionInput): Promise<Election>;
  update(id: string, patch: Partial<ElectionInput>): Promise<Election>;
  remove(id: string): Promise<void>;
}
