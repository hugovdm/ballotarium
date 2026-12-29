import type { Firestore } from 'firebase/firestore';

/**
 * Firebase, client side only, with the plain web SDK. It is loaded lazily on
 * first use, so pages that never share or open a shared election don't
 * download it. Only data/firestoreSealedElections.ts should call $firestore:
 * everything else goes through composables.
 */
export default defineNuxtPlugin(() => {
  const config = useRuntimeConfig().public.firebase;
  let firestore: Promise<Firestore> | null = null;

  async function connect(): Promise<Firestore> {
    const missing = (
      ['apiKey', 'authDomain', 'projectId', 'appId'] as const
    ).filter((k) => !config[k]);
    if (missing.length) {
      throw new Error(
        `Firebase isn't configured. Set ${missing
          .map(
            (k) =>
              `NUXT_PUBLIC_FIREBASE_${k.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}`,
          )
          .join(', ')}.`,
      );
    }
    const [{ initializeApp }, { connectFirestoreEmulator, getFirestore }] =
      await Promise.all([import('firebase/app'), import('firebase/firestore')]);
    const { emulatorHost, ...options } = config;
    const db = getFirestore(initializeApp(options));
    if (emulatorHost) {
      const [host, port] = emulatorHost.split(':');
      connectFirestoreEmulator(db, host!, Number(port ?? 8080));
    }
    return db;
  }

  return {
    provide: {
      firestore: (): Promise<Firestore> => {
        firestore ??= connect().catch((e) => {
          firestore = null;
          throw e;
        });
        return firestore;
      },
    },
  };
});
