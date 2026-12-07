import { createHash, randomBytes } from "node:crypto";
import { applicationDefault, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore, Timestamp } from "firebase-admin/firestore";
import { learning, learningActions, LearningError } from "./learning";

export const runtime = "nodejs";

class RequestError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

function firebase() {
  const projectId = process.env.TEKU_FIREBASE_PROJECT_ID || "";
  const auth = process.env.FIREBASE_AUTH_EMULATOR_HOST;
  const firestore = process.env.FIRESTORE_EMULATOR_HOST;
  const local = auth === "127.0.0.1:9099" && firestore === "127.0.0.1:8080";
  if (!projectId || (projectId.startsWith("demo-") ? !local : Boolean(auth || firestore))) {
    throw new RequestError(503, "Household service is unavailable.");
  }
  const app = getApps().find(({ name }) => name === "teku-households") ??
    initializeApp(local ? { projectId } : { projectId, credential: applicationDefault() }, "teku-households");
  return { auth: getAuth(app), db: getFirestore(app), local };
}

function value(input: unknown, pattern: RegExp, message: string) {
  if (typeof input !== "string" || !pattern.test(input)) throw new RequestError(400, message);
  return input;
}

function email(input: unknown) {
  return value(typeof input === "string" ? input.trim().toLowerCase() : input,
    /^(?=.{3,254}$)[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid email address.");
}

function checkInvite(data: FirebaseFirestore.DocumentData | undefined, address: string) {
  if (!data || data.email !== address) throw new RequestError(404, "This invite does not match this email.");
  if (data.revokedAt) throw new RequestError(410, "This invite was revoked.");
  if (data.usedAt) throw new RequestError(410, "This invite has already been used.");
  if (data.expiresAt.toMillis() <= Date.now()) throw new RequestError(410, "This invite has expired.");
}

export async function POST(request: Request) {
  try {
    let body;
    try {
      body = JSON.parse(await request.text());
      if (!body || typeof body !== "object" || Array.isArray(body)) throw new Error();
    } catch {
      throw new RequestError(400, "Invalid request.");
    }
    const { db, auth, local } = firebase();
    const action = body.action;
    if (action === "check") {
      const code = value(body.code, /^[a-f0-9]{64}$/, "Invalid invitation link.");
      const hash = createHash("sha256").update(code).digest("hex");
      checkInvite((await db.doc(`householdInvites/${hash}`).get()).data(), email(body.email));
      return Response.json({ ok: true });
    }

    const header = request.headers.get("authorization");
    if (!header?.startsWith("Bearer ")) throw new RequestError(401, "Sign in first.");
    const identity = await auth.verifyIdToken(header.slice(7), true).catch(() => {
      throw new RequestError(401, "Sign in again.");
    });
    if (!identity.email_verified || !identity.email) throw new RequestError(403, "Verify your email first.");
    const uid = identity.uid;
    const memberships = db.collection("householdAccess").doc(uid).collection("memberships");
    const role = db.collection("platformRoles").doc(uid);

    if (action === "list") {
      const rows = await memberships.get();
      return Response.json({ households: rows.docs.map((entry) => ({
        id: entry.id, name: entry.get("name"), role: entry.get("role"),
      })) });
    }

    if (action === "create") {
      const name = value(typeof body.name === "string" ? body.name.trim() : body.name,
        /^[^\p{Cc}]{1,80}$/u, "Enter a household name of up to 80 characters.");
      const household = db.collection("households").doc();
      await db.runTransaction(async (tx) => {
        if ((await tx.get(role)).get("role") !== "superadmin") {
          throw new RequestError(403, "Only a platform superadmin can create a household.");
        }
        tx.create(household, { name, createdAt: FieldValue.serverTimestamp() });
        tx.create(household.collection("members").doc(uid), { role: "owner", createdAt: FieldValue.serverTimestamp() });
        tx.create(memberships.doc(household.id), { name, role: "owner" });
      });
      return Response.json({ id: household.id }, { status: 201 });
    }

    if (action === "accept") {
      const code = value(body.code, /^[a-f0-9]{64}$/, "Invalid invitation link.");
      const hash = createHash("sha256").update(code).digest("hex");
      const invitation = db.doc(`householdInvites/${hash}`);
      const id = await db.runTransaction(async (tx) => {
        const data = (await tx.get(invitation)).data();
        checkInvite(data, email(identity.email));
        const household = db.collection("households").doc(data!.householdId);
        const member = household.collection("members").doc(uid);
        const [home, current, issuer] = await Promise.all([
          tx.get(household), tx.get(member), tx.get(household.collection("members").doc(data!.issuedBy)),
        ]);
        if (!home.exists || issuer.get("role") !== "owner") throw new RequestError(410, "This invite is no longer valid.");
        if (current.exists) throw new RequestError(409, "You already belong to this household.");
        tx.create(member, { role: "admin", createdAt: FieldValue.serverTimestamp() });
        tx.create(memberships.doc(household.id), { name: home.get("name"), role: "admin" });
        tx.update(invitation, { usedAt: FieldValue.serverTimestamp(), usedBy: uid });
        tx.create(household.collection("audit").doc(), { action: "invite.accepted", inviteId: hash, actor: uid, at: FieldValue.serverTimestamp() });
        return household.id;
      });
      return Response.json({ id });
    }

    if (![...learningActions, "issue", "revoke", "invitations"].includes(action)) throw new RequestError(400, "Unknown action.");
    const id = value(body.householdId, /^[A-Za-z0-9]{20}$/, "Invalid household.");
    const household = db.collection("households").doc(id);
    if (learningActions.includes(action)) return Response.json(await learning(db, household, uid, body, local));
    const owner = household.collection("members").doc(uid);
    const invitations = db.collection("householdInvites");
    if (action === "invitations") {
      if ((await owner.get()).get("role") !== "owner") throw new RequestError(403, "Household owner access required.");
      const rows = await invitations.where("householdId", "==", id).get();
      return Response.json({ invitations: rows.docs.map((entry) => ({
        id: entry.id, email: entry.get("email"), expiresAt: entry.get("expiresAt").toMillis(),
        status: entry.get("revokedAt") ? "Revoked" : entry.get("usedAt") ? "Used" :
          entry.get("expiresAt").toMillis() <= Date.now() ? "Expired" : "Pending",
      })) });
    }
    const code = action === "issue" ? randomBytes(32).toString("hex") : null;
    const hash = code ? createHash("sha256").update(code).digest("hex") :
      value(body.inviteId, /^[a-f0-9]{64}$/, "Invalid invitation.");
    const invitation = invitations.doc(hash);
    const expiresAt = Date.now() + 48 * 60 * 60 * 1000;
    await db.runTransaction(async (tx) => {
      if ((await tx.get(owner)).get("role") !== "owner") throw new RequestError(403, "Household owner access required.");
      if (action === "issue") {
        tx.create(invitation, {
          householdId: id, email: email(body.email), issuedBy: uid,
          expiresAt: Timestamp.fromMillis(expiresAt), createdAt: FieldValue.serverTimestamp(),
        });
      } else {
        const existing = await tx.get(invitation);
        if (existing.get("householdId") !== id) throw new RequestError(404, "Invitation not found.");
        if (existing.get("usedAt")) throw new RequestError(409, "This invite was already used.");
        if (existing.get("revokedAt")) return;
        tx.update(invitation, { revokedAt: FieldValue.serverTimestamp() });
      }
      tx.create(household.collection("audit").doc(), {
        action: action === "issue" ? "invite.issued" : "invite.revoked", inviteId: hash, actor: uid, at: FieldValue.serverTimestamp(),
      });
    });
    return code ? Response.json({ code, expiresAt }, { status: 201 }) : Response.json({ ok: true });
  } catch (error) {
    if (error instanceof RequestError || error instanceof LearningError) return Response.json({ error: error.message }, { status: error.status });
    return Response.json({ error: "Household request failed. Try again." }, { status: 500 });
  }
}
