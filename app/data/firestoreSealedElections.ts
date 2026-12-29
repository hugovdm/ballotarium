import type { Firestore } from 'firebase/firestore';
import type { Sealed } from '~/utils/encryption';
import type { SealedElectionStore } from './sealedElections';

/**
 * Shared elections in Firestore, one document per share in the
 * `sealedElections` collection:
 *   { v: 1, iv: Bytes(12), ciphertext: Bytes, createdAt: server time }
 * firestore.rules lets anyone create one or read one by id, and nothing else:
 * no listing, no edits, no deletes.
 */

const COLLECTION = 'sealedElections';
/** Firestore caps a document at 1 MiB; keep room for the other fields. */
const MAX_CIPHERTEXT = 1_000_000;

export function createFirestoreSealedElectionStore(
  firestore: () => Promise<Firestore>,
): SealedElectionStore {
  const sdk = () => import('firebase/firestore');

  return {
    async newId() {
      const [db, { collection, doc }] = await Promise.all([firestore(), sdk()]);
      return doc(collection(db, COLLECTION)).id;
    },

    async put(id, sealed) {
      if (sealed.ciphertext.length > MAX_CIPHERTEXT) {
        throw new Error(
          `This election is too large to share (${Math.round(sealed.ciphertext.length / 1024)} KB after compression, the limit is about 975 KB).`,
        );
      }
      const [db, { Bytes, doc, serverTimestamp, setDoc }] = await Promise.all([
        firestore(),
        sdk(),
      ]);
      await setDoc(doc(db, COLLECTION, id), {
        v: 1,
        iv: Bytes.fromUint8Array(sealed.iv),
        ciphertext: Bytes.fromUint8Array(sealed.ciphertext),
        createdAt: serverTimestamp(),
      });
    },

    async get(id) {
      const [db, { doc, getDoc }] = await Promise.all([firestore(), sdk()]);
      const snap = await getDoc(doc(db, COLLECTION, id));
      if (!snap.exists()) return null;
      const data = snap.data();
      return {
        iv: data.iv.toUint8Array(),
        ciphertext: data.ciphertext.toUint8Array(),
      };
    },
  };
}
