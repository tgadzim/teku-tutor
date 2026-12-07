"use client";

import type { User } from "firebase/auth";
import { useEffect, useState, type FormEvent } from "react";
import { householdRequest } from "./household-request";
import { gardenLesson, levels, masteryStates } from "./lesson";

type Learner = { id: string; name: string; level: string; year: string };
type Entry = {
  id: string; day: string; title: string; version: string; complete: boolean;
  score: number | null; support: string; note: string; mastery: string; followUp: string;
};

function shift(day: string, days: number) {
  const result = new Date(day);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}

function monday(day: string) {
  return shift(day, -((new Date(day).getUTCDay() + 6) % 7));
}

function malaysiaToday() {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kuala_Lumpur", dateStyle: "short" }).format(new Date());
}

export function LearningWorkspace({ householdId, user, emulator }: { householdId: string; user: User; emulator: boolean }) {
  const [learners, setLearners] = useState<Learner[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [selected, setSelected] = useState("");
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const active = learners.find((item) => item.id === selected);

  useEffect(() => {
    let active = true;
    householdRequest<{ learners: Learner[] }>({ action: "learners", householdId }, user)
      .then((result) => {
        if (active) {
          setLearners(result.learners);
          setLoaded(true);
        }
      })
      .catch((error: Error) => { if (active) setError(error.message); });
    return () => { active = false; };
  }, [householdId, user]);

  async function update(action: string, fields: Record<string, string>) {
    setBusy(true);
    setError("");
    try {
      const result = await householdRequest<{ id?: string }>({ action, householdId, ...fields }, user);
      const profiles = await householdRequest<{ learners: Learner[] }>({ action: "learners", householdId }, user);
      setLearners(profiles.learners);
      if (result.id) setSelected(result.id);
      setEditing(false);
    } catch (error) { setError(error instanceof Error ? error.message : "Could not save."); }
    finally { setBusy(false); }
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    void update("saveLearner", { ...fields, ...(editing && active ? { learnerId: active.id } : {}) });
  }

  return <section>
    <h2>Learners</h2>
    <label>Active learner<select value={selected} onChange={(event) => {
      setSelected(event.target.value); setEditing(false);
    }}>
      <option value="">Choose a learner</option>
      {learners.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.level} · {item.year}</option>)}
    </select></label>
    {emulator && <button disabled={busy || !loaded} onClick={() => void update("sampleLearners", {})}>Load fictional profiles</button>}
    {active && <button disabled={busy} onClick={() => setEditing(!editing)}>{editing ? "Cancel edit" : "Edit learner"}</button>}
    <details key={editing ? active?.id : "add"} open={editing || !learners.length || undefined}>
      <summary>{editing ? "Edit learner profile" : "Add learner"}</summary>
      <form onSubmit={save}>
        <label>Display name<input name="name" maxLength={50} defaultValue={editing ? active?.name : ""} required /></label>
        <label>School year<input name="year" defaultValue={editing ? active?.year : "2027"} pattern="20[0-9]{2}" required /></label>
        <label>Level<select name="level" defaultValue={editing ? active?.level : "Year 4"}>
          {levels.map((level) => <option key={level}>{level}</option>)}
        </select></label>
        <button disabled={busy || !loaded}>Save profile</button>
      </form>
    </details>
    <p role="status">{error}</p>
    {active && <WeeklyPlan key={active.id + active.year} householdId={householdId} user={user} learner={active} />}
  </section>;
}

function WeeklyPlan({ householdId, user, learner }: { householdId: string; user: User; learner: Learner }) {
  const today = malaysiaToday();
  const [week, setWeek] = useState(() => monday(today.startsWith(learner.year) ? today : `${learner.year}-01-04`));
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [refresh, setRefresh] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const end = shift(week, 6);
  const days = Array.from({ length: 7 }, (_, index) => shift(week, index));

  useEffect(() => {
    let active = true;
    householdRequest<{ entries: Entry[] }>({ action: "plan", householdId, learnerId: learner.id, from: week, to: end }, user)
      .then((result) => { if (active) setEntries(result.entries); })
      .catch((error: Error) => { if (active) setMessage(error.message); });
    return () => { active = false; };
  }, [householdId, learner.id, user, week, end, refresh]);

  async function save(event: FormEvent<HTMLFormElement>, action: string, day?: string) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    if (day) fields.day = day;
    setBusy(true);
    setMessage("");
    try {
      await householdRequest({ action, householdId, learnerId: learner.id, ...fields }, user);
      setMessage(action === "record" ? "Progress saved." : "Lesson scheduled.");
      setRefresh((count) => count + 1);
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not save."); }
    finally { setBusy(false); }
  }

  return <section>
    <h2>{learner.name}’s weekly plan</h2>
    <p>Malaysia time · {week} to {end}</p>
    <button onClick={() => { setEntries(null); setWeek(shift(week, -7)); }} disabled={busy}>Previous week</button>
    <button onClick={() => { setEntries(null); setWeek(shift(week, 7)); }} disabled={busy}>Next week</button>
    {learner.level === "Year 4" && <form onSubmit={(event) => void save(event, "schedule")}>
      <label>Schedule {gardenLesson.title}<select name="day" required>
        {days.filter((day) => day.startsWith(learner.year)).map((day) => <option key={day}>{day}</option>)}
      </select></label>
      <button disabled={busy || !days.some((day) => day.startsWith(learner.year))}>Schedule lesson</button>
    </form>}
    <p role="status">{message}</p>
    {entries === null ? <p>Loading weekly plan…</p> : entries.length === 0 ? <p>No lessons scheduled this week.</p> :
      entries.map((entry) => <article className="lesson" key={entry.id}>
        <h3>{entry.title}</h3>
        <p>{entry.day === today ? "Today · " : ""}{entry.day} · {entry.complete ? "Completed" : "Scheduled"} · {entry.score === null ? "Unscored" : `${entry.score}/5`} · {entry.mastery}</p>
        {entry.version === gardenLesson.version && <Lesson />}
        <details>
          <summary>Record progress</summary>
          <form onSubmit={(event) => void save(event, "record", entry.day)}>
            <label>Completion<select name="complete" defaultValue={String(entry.complete)}><option value="false">Open</option><option value="true">Complete</option></select></label>
            <label>Score out of 5<input name="score" type="number" min="0" max="5" defaultValue={entry.score ?? ""} /></label>
            <label>Support<select name="support" defaultValue={entry.support}><option value="">Unrecorded</option><option>Independent</option><option>Prompted</option></select></label>
            <label>Observation or supporting phrase<textarea name="note" maxLength={1500} defaultValue={entry.note} /></label>
            <label>Mastery<select name="mastery" defaultValue={entry.mastery}>{masteryStates.map((state) => <option key={state}>{state}</option>)}</select></label>
            <label>Follow-up date<input name="followUp" type="date" min={entry.day} defaultValue={entry.followUp} /></label>
            <button disabled={busy}>Save progress</button>
          </form>
        </details>
      </article>)}
  </section>;
}

function Lesson() {
  return <details>
    <summary>Open lesson · {gardenLesson.minutes} minutes</summary>
    <p>{gardenLesson.objective}</p>
    <p>Draft curriculum mapping. <a href={gardenLesson.source}>{gardenLesson.standard}</a>. Confirm the applicable 2027 school stream before using it as a verified alignment.</p>
    <details><summary>Parent teaching guide</summary><ol>{gardenLesson.steps.map((step) => <li key={step}>{step}</li>)}</ol></details>
    <h4>Read the passage</h4>
    {gardenLesson.passage.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
    <p>Find the phrase that tells how the pupils will travel.</p>
    <details><summary>Reveal the phrase</summary><p>“walk to the garden”</p></details>
    <h4>Worksheet</h4>
    <ol>{gardenLesson.questions.map((question) => <li key={question}>{question}</li>)}</ol>
    <p>Point to the words that prove one of your answers.</p>
    <details><summary>Parent answer key and rubric</summary>
      <ol>{gardenLesson.answers.map((answer) => <li key={answer}>{answer}</li>)}</ol>
      <p>One point per answer. Four independent answers and one supporting phrase meet the session target. Try an unfamiliar passage before judging the skill secure. After prompts, model scanning again.</p>
    </details>
  </details>;
}
