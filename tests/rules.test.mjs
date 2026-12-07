import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { assertFails, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc } from "firebase/firestore";
import { ref, uploadString } from "firebase/storage";

const projectId = "demo-teku-tutor";
let environment;

before(async () => {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Run npm run test:rules");
  assert.ok(process.env.FIREBASE_STORAGE_EMULATOR_HOST, "Storage emulator required");
  environment = await initializeTestEnvironment({ projectId });
});

after(async () => { await environment?.cleanup(); });

test("Firestore blocks anonymous reads and signed-in client reads and writes", async () => {
  const path = "households/sample/learners/sample-year4";
  await environment.withSecurityRulesDisabled(async (context) => {
    await setDoc(doc(context.firestore(), path), { displayName: "Mika" });
  });
  await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), path)));
  const db = environment.authenticatedContext("sample-parent").firestore();
  await assertFails(getDoc(doc(db, path)));
  await assertFails(setDoc(doc(db, path), { displayName: "Nori" }));
});

test("Storage blocks signed-in client uploads", async () => {
  const storage = environment.authenticatedContext("sample-parent").storage();
  await assertFails(uploadString(ref(storage, "households/sample/evidence/example.txt"), "dummy"));
});

test("Auth emulator responds", async () => {
  const host = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  assert.ok(host);
  const response = await fetch(`http://${host}/emulator/v1/projects/${projectId}/config`);
  assert.equal(response.status, 200);
});
