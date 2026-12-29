import { ref } from 'vue';
import type { ElectionRepository } from '~/data/elections';
import { createIndexedDbElectionRepository } from '~/data/indexedDbElections';

let repository: ElectionRepository | null = null;

/** Goes up after every change to the saved elections, so lists can refresh. */
export const electionsRevision = ref(0);

function announceChanges(r: ElectionRepository): ElectionRepository {
  async function announced<T>(change: Promise<T>): Promise<T> {
    const result = await change;
    electionsRevision.value++;
    return result;
  }
  return {
    list: () => r.list(),
    get: (id) => r.get(id),
    create: (input) => announced(r.create(input)),
    update: (id, patch) => announced(r.update(id, patch)),
    remove: (id) => announced(r.remove(id)),
  };
}

/**
 * The one place that decides where elections are stored. Swap the
 * implementation here (e.g. for a Firestore one) and nothing else changes.
 * Browser storage only exists on the client, so call the returned methods
 * from onMounted or event handlers, not during server render.
 */
export function useElections(): ElectionRepository {
  repository ??= announceChanges(createIndexedDbElectionRepository());
  return repository;
}
