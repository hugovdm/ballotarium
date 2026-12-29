import type { ElectionRepository } from '~/data/elections';
import { createIndexedDbElectionRepository } from '~/data/indexedDbElections';

let repository: ElectionRepository | null = null;

/**
 * The one place that decides where elections are stored. Swap the
 * implementation here (e.g. for a Firestore one) and nothing else changes.
 * Browser storage only exists on the client, so call the returned methods
 * from onMounted or event handlers, not during server render.
 */
export function useElections(): ElectionRepository {
  repository ??= createIndexedDbElectionRepository();
  return repository;
}
