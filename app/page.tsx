"use client";

import { useEffect, useState, type FormEvent } from "react";
import { createUserWithEmailAndPassword, onAuthStateChanged, sendEmailVerification, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { doc, getDocFromServer } from "firebase/firestore";
import { initializeClient } from "./firebase-client";
import { Households } from "./households";
import { householdRequest } from "./household-request";

type Client = NonNullable<ReturnType<typeof initializeClient>>;
type Access = "checking" | "sign-in" | "verify" | "invite" | "superadmin" | "failed";

const demoLearners = [
  { name: "Mika", level: "Year 4" },
  { name: "Rafi", level: "Year 2" },
  { name: "Nori", level: "Pre-school" },
];

export default function Home() {
  const [client, setClient] = useState<Client | null>();
  const [access, setAccess] = useState<Access>("checking");
  const [user, setUser] = useState<User | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState("");
  const [register, setRegister] = useState(false);

  useEffect(() => {
    let revision = 0;
    const connection = initializeClient();
    const readInvite = () => setInvite(new URLSearchParams(window.location.hash.slice(1)).get("invite") ?? "");
    readInvite();
    window.addEventListener("hashchange", readInvite);
    setClient(connection);
    if (!connection) return () => window.removeEventListener("hashchange", readInvite);
    const unsubscribe = onAuthStateChanged(connection.auth, async (account) => {
      const current = ++revision;
      setUser(account);
      setAccess("checking");
      let result: Access = "sign-in";
      try {
        if (account && !account.emailVerified) result = "verify";
        if (account?.emailVerified) {
          const role = await getDocFromServer(doc(connection.db, "platformRoles", account.uid));
          result = role.data()?.role === "superadmin" ? "superadmin" : "invite";
        }
      } catch {
        result = "failed";
      }
      if (revision === current) setAccess(result);
    }, () => setAccess("failed"));
    return () => { revision++; unsubscribe(); window.removeEventListener("hashchange", readInvite); };
  }, []);

  async function run(action: () => Promise<unknown>, failure: string, success = "") {
    setBusy(true);
    setMessage("");
    try {
      await action();
      setMessage(success);
    } catch {
      setMessage(failure);
    } finally {
      setBusy(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!client || busy) return;
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email")).trim();
    const password = String(form.get("password"));
    if (invite && register) {
      void run(async () => {
        await householdRequest({ action: "check", code: invite, email });
        const { user: account } = await createUserWithEmailAndPassword(client.auth, email, password);
        await sendEmailVerification(account);
      }, "Could not create an account. Check the invite and email, or sign in if you already have an account.", "Verification email sent.");
      return;
    }
    void run(
      () => signInWithEmailAndPassword(client.auth, email, password),
      "Could not sign in. Check your email and password and try again.",
    );
  }

  return (
    <main>
      {client?.emulator && <p className="tag">Local emulator</p>}
      <h1>Teku Tutor</h1>
      {client === null && <p>Sign-in is unavailable until Firebase is configured.</p>}
      {client !== null && access === "checking" && <p role="status">Checking your session…</p>}
      {access === "sign-in" && (
        <form onSubmit={submit}>
          <h2>{invite && register ? "Create invited account" : "Adult sign-in"}</h2>
          {invite && <p>Use the email address your household owner invited.</p>}
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete={invite && register ? "new-password" : "current-password"} minLength={invite && register ? 12 : undefined} required /></label>
          <button disabled={busy}>{invite && register ? "Create account" : "Sign in"}</button>
          {invite && <button type="button" disabled={busy} onClick={() => { setRegister(!register); setMessage(""); }}>
            {register ? "Use existing account" : "Create an account"}
          </button>}
        </form>
      )}
      {access === "verify" && user && (
        <section>
          <h2>Verify your email</h2>
          <p>Open the verification link, then sign out and sign back in.</p>
          <button disabled={busy} onClick={() => void run(
            () => sendEmailVerification(user), "Could not send the verification email.", "Verification email sent.",
          )}>Send verification email</button>
        </section>
      )}
      {user && (access === "invite" || access === "superadmin") && (
        <Households key={user.uid} user={user} superadmin={access === "superadmin"} code={invite} emulator={client?.emulator ?? false}
          onJoined={() => { window.history.replaceState(null, "", window.location.pathname); setInvite(""); }} />
      )}
      {access === "superadmin" && (
        <section>
          <h2>Platform superadmin</h2>
          <p>Your platform role is active.</p>
          {client?.emulator && (
            <>
              <h3>Sample learner profiles</h3>
              <ul>{demoLearners.map(({ name, level }) => (
                <li key={name}><strong>{name}</strong><span>{level}</span></li>
              ))}</ul>
            </>
          )}
        </section>
      )}
      {access === "failed" && <p role="alert">Could not check access. Reload the page to retry.</p>}
      {client && user && <button disabled={busy} onClick={() => void run(
        () => signOut(client.auth), "Could not sign out. Try again.",
      )}>Sign out</button>}
      <p role="status">{message}</p>
    </main>
  );
}
