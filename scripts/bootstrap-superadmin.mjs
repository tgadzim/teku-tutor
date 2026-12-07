import { applicationDefault, deleteApp, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";

const [projectId, uid, mode, ...extra] = process.argv.slice(2);
const emulatorHosts = [
  process.env.FIREBASE_AUTH_EMULATOR_HOST,
  process.env.FIRESTORE_EMULATOR_HOST,
];

async function bootstrap() {
  if (!/^[a-z][a-z0-9-]{4,29}$/.test(projectId ?? "") ||
      !uid || uid.length > 128 || uid.includes("/") || [".", ".."].includes(uid) ||
      extra.length || !["--emulator", "--production"].includes(mode)) {
    throw new Error("Usage: npm run bootstrap:superadmin -- PROJECT_ID AUTH_UID --emulator|--production");
  }
  const local = mode === "--emulator";
  if (local ? !projectId.startsWith("demo-") ||
      !emulatorHosts.every((host) => /^127\.0\.0\.1:\d+$/.test(host ?? "")) :
      projectId.startsWith("demo-") || emulatorHosts.some(Boolean)) {
    throw new Error("Project ID and emulator environment do not match the selected mode.");
  }

  const app = initializeApp(local ? { projectId } : { projectId, credential: applicationDefault() });
  try {
    const user = await getAuth(app).getUser(uid);
    if (user.disabled || !user.email || !user.emailVerified ||
        !user.providerData.some((provider) => provider.providerId === "password")) {
      throw new Error("Target must be an active, verified email/password account.");
    }
    const db = getFirestore(app);
    const lock = db.doc("platformConfig/firstSuperadmin");
    const role = db.collection("platformRoles").doc(uid);
    await db.runTransaction(async (transaction) => {
      const [existing, existingRole] = await Promise.all([transaction.get(lock), transaction.get(role)]);
      if (existing.exists) {
        if (existing.get("uid") === uid && existingRole.get("role") === "superadmin") return;
        throw new Error("First-superadmin setup is already assigned. Use an authorized recovery process.");
      }
      if (existingRole.exists) throw new Error("Target already has a platform role. Review manually.");
      transaction.create(lock, { uid, createdAt: FieldValue.serverTimestamp() });
      transaction.create(role, { role: "superadmin", createdAt: FieldValue.serverTimestamp() });
    });
    console.log("First superadmin confirmed for the requested UID.");
  } finally {
    await deleteApp(app);
  }
}

bootstrap().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
