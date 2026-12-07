import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { test } from "node:test";
import { deleteApp, initializeApp } from "firebase/app";
import { connectAuthEmulator, createUserWithEmailAndPassword, getAuth, signInWithEmailAndPassword } from "firebase/auth";
import { connectFirestoreEmulator, doc, getDocFromServer, getFirestore as getClientFirestore } from "firebase/firestore";
import { deleteApp as deleteAdminApp, initializeApp as initializeAdminApp } from "firebase-admin/app";
import { getAuth as getAdminAuth } from "firebase-admin/auth";
import { getFirestore, Timestamp } from "firebase-admin/firestore";

const projectId = "demo-teku-tutor";
const url = "http://127.0.0.1:4317/api/households";
const password = "Dummy-example-only-447!";

test("household owner can issue and revoke invites; only the verified invitee can redeem once", { timeout: 90000 }, async (t) => {
  assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST, "127.0.0.1:9099");
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, "127.0.0.1:8080");
  const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--hostname", "127.0.0.1", "--port", "4317"], {
    env: { ...process.env, TEKU_FIREBASE_PROJECT_ID: projectId, NEXT_TELEMETRY_DISABLED: "1" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let diagnostics = "";
  const capture = (chunk) => { diagnostics = (diagnostics + chunk.toString()).slice(-6000); };
  server.stdout.on("data", capture);
  server.stderr.on("data", capture);
  t.after(async () => {
    if (server.exitCode === null && server.signalCode === null) {
      const exited = once(server, "exit");
      server.kill();
      await exited;
    }
  });
  const admin = initializeAdminApp({ projectId });
  t.after(() => deleteAdminApp(admin));
  async function call(body, account) {
    const headers = { "Content-Type": "application/json" };
    if (account) headers.Authorization = `Bearer ${await account.getIdToken()}`;
    const response = await fetch(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15000) });
    return { status: response.status, body: await response.json() };
  }
  for (let attempt = 0; ; attempt++) {
    const ready = await call({ action: "list" }).catch(() => null);
    if (ready?.status === 401) break;
    assert.ok(attempt < 60 && server.exitCode === null, diagnostics);
    await delay(250);
  }

  function client(name) {
    const app = initializeApp({ projectId, apiKey: "demo-key" }, name);
    t.after(() => deleteApp(app));
    const auth = getAuth(app);
    connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
    return auth;
  }
  const auth = getAdminAuth(admin);
  const db = getFirestore(admin);
  async function existing(email) {
    await auth.createUser({ email, password, emailVerified: true });
    return (await signInWithEmailAndPassword(client(email), email, password)).user;
  }
  const owner = await existing("household-owner@example.test");
  const outsider = await existing("household-outsider@example.test");
  const address = "household-invitee@example.test";
  await db.doc(`platformRoles/${owner.uid}`).create({ role: "superadmin" });
  assert.equal((await call({ action: "create", name: "Forbidden home" }, outsider)).status, 403);
  const created = await call({ action: "create", name: "Dummy household" }, owner);
  assert.equal(created.status, 201, JSON.stringify(created));
  const householdId = created.body.id;
  const issue = (email, account = owner) => call({ action: "issue", householdId, email }, account);
  assert.equal((await issue(address, outsider)).status, 403);
  const issued = await issue(address.toUpperCase());
  assert.equal(issued.status, 201);
  assert.ok(issued.body.expiresAt > Date.now() + 47 * 60 * 60 * 1000);
  const code = issued.body.code;
  const idFor = (secret) => createHash("sha256").update(secret).digest("hex");
  const stored = await db.doc(`householdInvites/${idFor(code)}`).get();
  assert.equal(JSON.stringify(stored.data()).includes(code), false);
  assert.equal((await call({ action: "check", code, email: outsider.email })).status, 404);
  assert.equal((await call({ action: "check", code, email: address })).status, 200);
  assert.equal((await call({ action: "accept", code }, outsider)).status, 404);
  const inviteeAuth = client(address);
  const signup = await createUserWithEmailAndPassword(inviteeAuth, address, password);
  assert.equal((await call({ action: "accept", code }, signup.user)).status, 403);
  await auth.updateUser(signup.user.uid, { emailVerified: true });
  const invitee = (await signInWithEmailAndPassword(inviteeAuth, address, password)).user;

  const expired = await issue(address);
  await db.doc(`householdInvites/${idFor(expired.body.code)}`).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
  assert.equal((await call({ action: "accept", code: expired.body.code }, invitee)).status, 410);
  const revoked = await issue(address);
  const revoke = { action: "revoke", householdId, inviteId: idFor(revoked.body.code) };
  assert.equal((await call(revoke, outsider)).status, 403);
  assert.equal((await call(revoke, owner)).status, 200);
  assert.equal((await call({ action: "accept", code: revoked.body.code }, invitee)).status, 410);

  const outcomes = await Promise.all([call({ action: "accept", code }, invitee), call({ action: "accept", code }, invitee)]);
  assert.deepEqual(outcomes.map(({ status }) => status).sort(), [200, 410]);
  assert.equal((await call({ action: "accept", code }, invitee)).status, 410);
  assert.deepEqual((await call({ action: "list" }, invitee)).body.households, [{ id: householdId, name: "Dummy household", role: "admin" }]);
  assert.equal((await issue(outsider.email, invitee)).status, 403);
  assert.equal((await db.doc(`platformRoles/${invitee.uid}`).get()).exists, false);
  const clientDb = getClientFirestore(inviteeAuth.app);
  connectFirestoreEmulator(clientDb, "127.0.0.1", 8080);
  await assert.rejects(getDocFromServer(doc(clientDb, "householdInvites", idFor(code))), { code: "permission-denied" });
  await assert.rejects(getDocFromServer(doc(clientDb, "households", householdId, "members", invitee.uid)), { code: "permission-denied" });
  const audit = await db.collection(`households/${householdId}/audit`).get();
  assert.equal(audit.docs.filter((item) => item.get("action") === "invite.accepted").length, 1);

  const workspace = (action, fields = {}, account = invitee) => call({ action, householdId, ...fields }, account);
  assert.equal((await workspace("learners", {}, outsider)).status, 403);
  assert.equal((await workspace("sampleLearners", {}, owner)).status, 200);
  assert.equal((await workspace("sampleLearners", {}, owner)).status, 200);
  assert.equal((await workspace("learners")).body.learners.length, 3);
  const newProfile = await workspace("saveLearner", { name: "Dummy learner", year: "2027", level: "Year 4" });
  assert.equal(newProfile.status, 200);
  assert.equal((await workspace("saveLearner", { learnerId: newProfile.body.id, name: "Edited learner", year: "2027", level: "Year 4" })).status, 200);
  assert.equal((await workspace("learners")).body.learners.find(({ id }) => id === newProfile.body.id).name, "Edited learner");
  const fields = { learnerId: "sample-mika", day: "2027-01-06" };
  assert.equal((await workspace("schedule", { ...fields, learnerId: "sample-rafi" })).status, 400);
  assert.equal((await workspace("schedule", fields, outsider)).status, 403);
  assert.equal((await workspace("schedule", fields)).status, 200);
  assert.equal((await workspace("record", {
    ...fields, complete: "true", score: "4", support: "Independent", note: "Dummy reading evidence",
    mastery: "Not yet judged", followUp: "2027-01-12",
  })).status, 200);
  assert.equal((await workspace("schedule", fields)).status, 200);
  const week = { learnerId: "sample-mika", from: "2027-01-04", to: "2027-01-10" };
  const recorded = await workspace("plan", week, owner);
  assert.equal(recorded.body.entries.length, 1);
  assert.equal(recorded.body.entries[0].version, "year4-english-garden-v1");
  assert.equal(recorded.body.entries[0].complete, true);
  assert.equal(recorded.body.entries[0].score, 4);
  assert.equal(recorded.body.entries[0].mastery, "Not yet judged");
  assert.equal(recorded.body.entries[0].note, "Dummy reading evidence");
  assert.equal((await workspace("plan", week, outsider)).status, 403);
  assert.deepEqual((await workspace("plan", { ...week, learnerId: "sample-rafi" })).body.entries, []);

  const existingAccountInvite = await issue(outsider.email);
  assert.equal((await call({ action: "accept", code: existingAccountInvite.body.code }, outsider)).status, 200);
});
