# Teku Tutor

Teku Tutor is a family learning app. This foundation includes a Next.js preview with three fictional profiles and Firebase security checks against local emulators.

## Run locally

With Node.js 24, npm and Java 21 on your PATH, run `npm ci`. Use `npm run dev` to open the preview at port 3000. In a separate terminal, run `npm run emulators` to start Auth, Firestore, Storage and the emulator dashboard on port 4000.

Run `npm run typecheck`, `npm run build` and `npm run test:rules` to reproduce CI. Stop interactive emulators before starting the rules suite because it starts and stops its own instances on the same ports. Everything runs against the demo project ID. Application sign-in, invitations and household access are later issues. All client reads and writes are denied in this foundation.

[Eskoba Blueprints](https://github.com/tgadzim/eskoba-blueprints) informs the planned lesson catalog, viewer and progress design. This scaffold uses original code.
