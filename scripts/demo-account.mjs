import { deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { execFileSync } from "node:child_process";

if (process.env.FIREBASE_AUTH_EMULATOR_HOST !== "127.0.0.1:9099" ||
    process.env.FIRESTORE_EMULATOR_HOST !== "127.0.0.1:8080") {
  throw new Error("This command requires the local Auth and Firestore emulators.");
}
const projectId = "demo-teku-tutor";
const email = "prototype-owner@example.test";
const password = "Local-prototype-only-2027!";
const app = initializeApp({ projectId });
try {
  const auth = getAuth(app);
  const user = await auth.getUserByEmail(email).catch((error) => {
    if (error.code !== "auth/user-not-found") throw error;
    return auth.createUser({ email, password, emailVerified: true });
  });
  execFileSync(process.execPath, ["scripts/bootstrap-superadmin.mjs", projectId, user.uid, "--emulator"], { stdio: "inherit" });
  console.log(`Local sign-in: ${email} / ${password}`);
} finally {
  await deleteApp(app);
}
