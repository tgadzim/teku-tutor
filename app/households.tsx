"use client";

import type { User } from "firebase/auth";
import { useEffect, useState, type FormEvent } from "react";
import { LearningWorkspace } from "./learning-workspace";
import { householdRequest } from "./household-request";

type Household = { id: string; name: string; role: "owner" | "admin" };
type Invitation = { id: string; email: string; status: string; expiresAt: number };

export function Households({ user, superadmin, code, onJoined, emulator }: {
  user: User; superadmin: boolean; code: string; onJoined: () => void; emulator: boolean;
}) {
  const [homes, setHomes] = useState<Household[] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [selection, setSelection] = useState("");
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [link, setLink] = useState("");
  const [learningHome, setLearningHome] = useState("");
  const owner = homes?.find((home) => home.id === selection && home.role === "owner");

  useEffect(() => {
    let active = true;
    householdRequest<{ households: Household[] }>({ action: "list" }, user)
      .then(({ households }) => { if (active) setHomes(households); })
      .catch(() => { if (active) setMessage("Could not load households. Reload to retry."); });
    return () => { active = false; };
  }, [user]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try { await action(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Try again."); }
    finally { setBusy(false); }
  }

  async function loadInvites(id: string) {
    const result = await householdRequest<{ invitations: Invitation[] }>({ action: "invitations", householdId: id }, user);
    setInvitations(result.invitations);
  }

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    void run(async () => {
      const { id } = await householdRequest<{ id: string }>({ action: "create", name }, user);
      setHomes((current) => [...(current ?? []), { id, name, role: "owner" }]);
    });
  }

  function issue(event: FormEvent<HTMLFormElement>, householdId: string) {
    event.preventDefault();
    const email = String(new FormData(event.currentTarget).get("email"));
    void run(async () => {
      setLink("");
      const result = await householdRequest<{ code: string }>({ action: "issue", householdId, email }, user);
      setLink(`${window.location.origin}/#invite=${result.code}`);
      await loadInvites(householdId);
    });
  }

  return (
    <section>
      {homes === null && !message && <p role="status">Loading households…</p>}
      {code && <div>
        <h2>Household admin invitation</h2>
        <p>Accept with the verified email address the owner invited.</p>
        <button disabled={busy} onClick={() => void run(async () => {
          await householdRequest({ action: "accept", code }, user);
          onJoined();
          const { households } = await householdRequest<{ households: Household[] }>({ action: "list" }, user);
          setHomes(households);
        })}>Accept invitation</button>
      </div>}
      {homes?.length === 0 && !superadmin && !code && <><h2>Invitation required</h2><p>Ask your household owner for an invitation.</p></>}
      {homes && homes.length > 0 && <>
        <h2>Your households</h2>
        <ul>{homes.map(({ id, name, role }) => <li key={id}>
          <strong>{name}</strong><span>{role === "owner" ? "Owner" : "Household admin"}</span>
          <div><button onClick={() => setLearningHome(id)}>Open learning workspace</button></div>
          {role === "owner" && <div><button disabled={busy} onClick={() => void run(async () => {
            await loadInvites(id);
            setLink("");
            setSelection(id);
          })}>Manage invitations</button></div>}
        </li>)}</ul>
      </>}
      {superadmin && <form onSubmit={create}>
        <label>Household name<input name="name" maxLength={80} required /></label>
        <button disabled={busy || homes === null}>Create household</button>
      </form>}
      {owner && <>
        <h2>Invitations for {owner.name}</h2>
        <form onSubmit={(event) => issue(event, owner.id)}>
          <label>Admin email<input type="email" name="email" maxLength={254} required /></label>
          <button disabled={busy}>Create 48-hour invite</button>
        </form>
        {link && <label>Share this link privately<input readOnly value={link} onFocus={(event) => event.currentTarget.select()} /></label>}
        <ul>{invitations.map((invite) => <li key={invite.id}>
          <strong>{invite.email}</strong><span>{invite.status} · {new Date(invite.expiresAt).toLocaleString()}</span>
          {invite.status === "Pending" && <div><button disabled={busy} onClick={() => void run(async () => {
            await householdRequest({ action: "revoke", householdId: owner.id, inviteId: invite.id }, user);
            setLink("");
            await loadInvites(owner.id);
          })}>Revoke invite</button></div>}
        </li>)}</ul>
      </>}
      <p role="status">{message}</p>
      {learningHome && <LearningWorkspace key={learningHome} householdId={learningHome} user={user} emulator={emulator} />}
    </section>
  );
}
