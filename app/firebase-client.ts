import { getApp, getApps, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore } from "firebase/firestore";

function initializeClient() {
  const emulator = process.env.NEXT_PUBLIC_FIREBASE_EMULATORS === "true";
  const config = emulator
    ? { projectId: "demo-teku-tutor", apiKey: "demo-key" }
    : {
        projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
        apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
        authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
      };
  if (!config.projectId || !config.apiKey || (!emulator && !config.authDomain)) return null;

  const existing = getApps().some((app) => app.name === "teku-tutor");
  const app = existing ? getApp("teku-tutor") : initializeApp(config, "teku-tutor");
  const auth = getAuth(app);
  const db = getFirestore(app);
  if (emulator && !existing) {
    connectAuthEmulator(auth, "http://127.0.0.1:9099");
    connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  return { auth, db, emulator };
}

export { initializeClient };
