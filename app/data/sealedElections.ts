import type { Sealed } from '~/utils/encryption';

/**
 * Storage contract for shared elections. The store only ever holds encrypted
 * blobs: it never sees a key or a ballot. Pages go through
 * useSharedElections(), which encrypts and decrypts and picks this
 * implementation, so the backend can be swapped there.
 */
export interface SealedElectionStore {
  /** A fresh id, known before upload so it can be bound into the encryption. */
  newId(): Promise<string>;
  put(id: string, sealed: Sealed): Promise<void>;
  get(id: string): Promise<Sealed | null>;
}
