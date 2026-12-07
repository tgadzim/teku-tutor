# Teku Tutor

Teku Tutor is a family learning app. The first prototype includes an invite-only household workspace, private learner profiles, a weekly planner and one Year 4 English lesson.

## Try the prototype

1. Run `npm ci`, then start Firebase with `npm run emulators`.
2. In another terminal, run `npm run demo:account`, then `npm run demo:dev`. Use the fictional credentials printed by the first command at http://127.0.0.1:3000.
3. Create a household, open its learning workspace, load the fictional profiles, and select Mika. Schedule **The class garden visit** for a 2027 date in the displayed week.
4. Open the lesson and follow the parent guide. Record completion, score, support level, observation, mastery and a follow-up separately.

The prototype stores observations as text evidence. File uploads, a multi-lesson authoring system, teacher review accounts and a full-year curriculum library are outside this first slice. The Year 4 curriculum mapping is a candidate until the applicable 2027 KPM document and school stream are verified. Emulator data resets when the emulators stop unless exported.

## Browser regression test

Run `npx playwright install chromium`, then `npm run test:e2e` with Java 21 on your PATH. Stop any interactive Firebase emulators before running this command because the test needs those ports for its disposable environment. GitHub Actions runs the same test and retains a Playwright trace on failure. The test completes Mika's lesson with a synthetic score, then signs out, signs back in, and checks every saved field.

## Run locally

With Node.js 24, npm and Java 21 on your PATH, run `npm ci`. Use `npm run dev` to open the preview at port 3000. In a separate terminal, run `npm run emulators` to start Auth, Firestore, Storage and the emulator dashboard on port 4000.

Run `npm run typecheck`, `npm run build` and `npm run test:rules` to reproduce CI. Stop interactive emulators before starting the suite because it starts and stops its own instances on the same ports. The suite provisions fictional accounts against the demo project ID.

## Adult sign-in and first superadmin

Start the emulators and run `NEXT_PUBLIC_FIREBASE_EMULATORS=true npm run dev`. Add a dummy email/password user in the Auth emulator dashboard. Sign in, request the verification email, and open the verification link printed by the Auth emulator. Copy the user's Auth UID and run:

```sh
FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run bootstrap:superadmin -- demo-teku-tutor AUTH_UID --emulator
```

For a live Firebase project, enable Email/Password, deploy the Firestore rules, and configure the app with `NEXT_PUBLIC_FIREBASE_PROJECT_ID`, `NEXT_PUBLIC_FIREBASE_API_KEY`, and `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`. Create the intended adult account through Firebase administration, have the owner verify the address, and confirm the UID in Firebase Auth. From a trusted workstation with Google Application Default Credentials authorized to read Firebase Auth users and write Firestore in the target project, run:

```sh
npm run bootstrap:superadmin -- YOUR_PROJECT_ID AUTH_UID --production
```

The role and first-admin marker are created atomically. Re-running for the same active superadmin is safe. Switching to another UID requires a separate authorized recovery procedure. Platform roles are separate from household membership. Each verified account can check only its own platform role.

## Household admin invitations

For local use, start the app with the server and browser connected to the emulators:

```sh
TEKU_FIREBASE_PROJECT_ID=demo-teku-tutor NEXT_PUBLIC_FIREBASE_EMULATORS=true \
  FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run dev
```

Sign in as the superadmin, create a household, then open **Manage invitations**. Enter the invitee's email and share the generated link privately. The link expires after 48 hours and can be revoked before use. The raw link is shown at creation only. The app does not send invitation email.

The invited adult opens the link, signs in or creates an account with the invited email address, verifies it, then accepts the invitation. After verifying, sign out and back in from the same invite page to refresh the session. Household admins can manage learner profiles and lesson progress in their own household.

For live hosting, set the server-only `TEKU_FIREBASE_PROJECT_ID` to the same project configured for the browser. Run the Next.js server with a dedicated runtime identity authorized to verify Firebase users and access Firestore via Application Default Credentials. Omit emulator variables. The emulator suite exercises the real invite endpoint on loopback port 4317.

[Eskoba Blueprints](https://github.com/tgadzim/eskoba-blueprints) informs the planned lesson catalog, viewer and progress design. This scaffold uses original code.
