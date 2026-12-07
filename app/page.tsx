"use client";

import { useEffect, useState, type FormEvent } from "react";
import { onAuthStateChanged, sendEmailVerification, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { doc, getDocFromServer } from "firebase/firestore";
import { initializeClient } from "./firebase-client";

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

  useEffect(() => {
    let revision = 0;
    const connection = initializeClient();
    setClient(connection);
    if (!connection) return;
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
    return () => { revision++; unsubscribe(); };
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
    void run(
      () => signInWithEmailAndPassword(client.auth, String(form.get("email")).trim(), String(form.get("password"))),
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
          <h2>Adult sign-in</h2>
          <label>Email<input name="email" type="email" autoComplete="username" required /></label>
          <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
          <button disabled={busy}>Sign in</button>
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
      {access === "invite" && <section><h2>Invitation required</h2><p>Ask your household owner for access.</p></section>}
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
