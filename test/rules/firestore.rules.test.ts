/**
 * Tests firestore.rules against the Firestore emulator. The rules are the
 * only server-side protection for shared elections, so every allow and deny
 * in them is checked here. Run with `npm run test:rules`, which starts the
 * emulator (needs Java 21+).
 */
import { readFileSync } from 'node:fs';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  Bytes,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-ballotarium',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
});
afterAll(() => env?.cleanup());
beforeEach(() => env.clearFirestore());

const bytes = (n: number) => Bytes.fromUint8Array(new Uint8Array(n).fill(7));
const valid = () => ({
  v: 1,
  iv: bytes(12),
  ciphertext: bytes(100),
  createdAt: serverTimestamp(),
});
const anon = () => env.unauthenticatedContext().firestore();

async function seed(id = 'x') {
  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'sealedElections', id), {
      v: 1,
      iv: bytes(12),
      ciphertext: bytes(100),
      createdAt: Timestamp.now(),
    });
  });
}

describe('sealedElections', () => {
  it('lets anyone create a well-formed share', async () => {
    await assertSucceeds(setDoc(doc(anon(), 'sealedElections', 'a'), valid()));
  });

  it('lets anyone read a share by id', async () => {
    await seed('x');
    await assertSucceeds(getDoc(doc(anon(), 'sealedElections', 'x')));
  });

  it("refuses listing, so ids can't be discovered", async () => {
    await seed('x');
    await assertFails(getDocs(collection(anon(), 'sealedElections')));
  });

  it('refuses overwriting, editing and deleting', async () => {
    await seed('x');
    const ref = doc(anon(), 'sealedElections', 'x');
    await assertFails(setDoc(ref, valid()));
    await assertFails(updateDoc(ref, { ciphertext: bytes(50) }));
    await assertFails(deleteDoc(ref));
  });

  it('refuses extra or missing fields', async () => {
    const ref = doc(anon(), 'sealedElections', 'a');
    await assertFails(setDoc(ref, { ...valid(), name: 'plain text' }));
    const { createdAt: _, ...noTime } = valid();
    await assertFails(setDoc(ref, noTime));
    const { iv: __, ...noIv } = valid();
    await assertFails(setDoc(ref, noIv));
  });

  it('refuses wrong versions and types', async () => {
    const ref = doc(anon(), 'sealedElections', 'a');
    await assertFails(setDoc(ref, { ...valid(), v: 2 }));
    await assertFails(setDoc(ref, { ...valid(), iv: 'not bytes' }));
    await assertFails(setDoc(ref, { ...valid(), ciphertext: 'A,B,C' }));
  });

  it('checks the IV and ciphertext sizes', async () => {
    const ref = doc(anon(), 'sealedElections', 'a');
    await assertFails(setDoc(ref, { ...valid(), iv: bytes(16) }));
    await assertFails(setDoc(ref, { ...valid(), ciphertext: bytes(16) }));
    await assertSucceeds(setDoc(ref, { ...valid(), ciphertext: bytes(17) }));
  });

  it('refuses a client-chosen timestamp', async () => {
    await assertFails(
      setDoc(doc(anon(), 'sealedElections', 'a'), {
        ...valid(),
        createdAt: Timestamp.fromMillis(0),
      }),
    );
  });
});

describe('everything else', () => {
  it('is closed', async () => {
    const db = anon();
    await assertFails(setDoc(doc(db, 'elections', 'a'), { name: 'x' }));
    await assertFails(getDoc(doc(db, 'elections', 'a')));
    await assertFails(
      setDoc(doc(db, 'sealedElections', 'x', 'sub', 'y'), { a: 1 }),
    );
    const authed = env.authenticatedContext('alice').firestore();
    await assertFails(setDoc(doc(authed, 'users', 'alice'), { a: 1 }));
  });
});
