import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { test } from "node:test";
import { deleteApp, initializeApp } from "firebase/app";
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword, signOut } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDocFromServer, getFirestore, setDoc } from "firebase/firestore";
import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";

const exec = promisify(execFile);
const projectId = "demo-teku-tutor";
const bootstrap = (uid) => exec(process.execPath, ["scripts/bootstrap-superadmin.mjs", projectId, uid, "--emulator"]);

test("adult sign-in and first superadmin provisioning enforce the access boundary", async (t) => {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
  const operator = initializeAdminApp({ projectId });
  const client = initializeApp({ projectId, apiKey: "demo-key" });
  t.after(async () => { await Promise.all([deleteApp(client), deleteAdminApp(operator)]); });
  const auth = getAuth(client);
  connectAuthEmulator(auth, "http://127.0.0.1:9099");
  const db = getFirestore(client);
  connectFirestoreEmulator(db, "127.0.0.1", 8080);

  const password = "Emulator-example-only-42!";
  const owner = await getAdminAuth(operator).createUser({ email: "owner@example.test", password, emailVerified: true });
  const guest = await getAdminAuth(operator).createUser({ email: "guest@example.test", password, emailVerified: true });
  const pending = await getAdminAuth(operator).createUser({ email: "pending@example.test", password });
  const ownerRole = doc(db, "platformRoles", owner.uid);
  await assert.rejects(getDocFromServer(ownerRole), { code: "permission-denied" });
  await assert.rejects(bootstrap(pending.uid), /active, verified/);
  await assert.rejects(signInWithEmailAndPassword(auth, owner.email, "wrong-password"));
  await signInWithEmailAndPassword(auth, guest.email, password);
  const guestRole = doc(db, "platformRoles", guest.uid);
  assert.equal((await getDocFromServer(guestRole)).exists(), false);
  await assert.rejects(setDoc(guestRole, { role: "superadmin" }), { code: "permission-denied" });

  await bootstrap(owner.uid);
  await bootstrap(owner.uid);
  await assert.rejects(bootstrap(guest.uid), /already assigned/);
  await assert.rejects(getDocFromServer(ownerRole), { code: "permission-denied" });
  await signOut(auth);
  await signInWithEmailAndPassword(auth, owner.email, password);
  assert.equal((await getDocFromServer(ownerRole)).data().role, "superadmin");
  await assert.rejects(setDoc(ownerRole, { role: "viewer" }), { code: "permission-denied" });
  await assert.rejects(getDocFromServer(doc(db, "platformConfig", "firstSuperadmin")), { code: "permission-denied" });
});
