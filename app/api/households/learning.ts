import { FieldValue, type DocumentReference, type Firestore } from "firebase-admin/firestore";
import { gardenLesson, levels, masteryStates } from "../../lesson";

export class LearningError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export const learningActions = ["learners", "saveLearner", "sampleLearners", "plan", "schedule", "record"];

function field(input: unknown, pattern: RegExp, message: string) {
  if (typeof input !== "string" || !pattern.test(input)) throw new LearningError(400, message);
  return input;
}

function date(input: unknown) {
  const day = field(input, /^20\d\d-\d\d-\d\d$/, "Choose a valid date.");
  const parsed = new Date(day);
  if (!Number.isFinite(+parsed) || parsed.toISOString().slice(0, 10) !== day) {
    throw new LearningError(400, "Choose a valid date.");
  }
  return day;
}

export async function learning(
  db: Firestore, household: DocumentReference, uid: string, body: Record<string, unknown>, local: boolean,
) {
  const action = body.action;
  const member = household.collection("members").doc(uid);
  const learners = household.collection("learners");
  return db.runTransaction(async (tx) => {
    const role = (await tx.get(member)).get("role");
    if (role !== "owner" && role !== "admin") throw new LearningError(403, "Household access required.");
    if (action === "learners") {
      const result = await tx.get(learners.orderBy("name"));
      return { learners: result.docs.map((item) => ({
        id: item.id, name: item.get("name"), level: item.get("level"), year: item.get("year"),
      })) };
    }
    if (action === "sampleLearners") {
      if (!local) throw new LearningError(403, "Sample profiles are available in the emulator.");
      const samples = [["mika", "Mika", "Year 4"], ["rafi", "Rafi", "Year 2"], ["nori", "Nori", "Pre-school"]];
      const missing = await Promise.all(samples.map(([id]) => tx.get(learners.doc(`sample-${id}`))));
      samples.forEach(([id, name, level], index) => {
        if (!missing[index].exists) tx.create(learners.doc(`sample-${id}`), { name, level, year: "2027" });
      });
      return { ok: true };
    }
    const learner = body.learnerId === undefined && action === "saveLearner" ? learners.doc() :
      learners.doc(field(body.learnerId, /^(?:[A-Za-z0-9]{20}|sample-(?:mika|rafi|nori))$/, "Choose a learner."));
    if (action === "saveLearner") {
      const name = field(typeof body.name === "string" ? body.name.trim() : body.name,
        /^[^\p{Cc}]{1,50}$/u, "Enter a display name of up to 50 characters.");
      const year = field(body.year, /^20\d{2}$/, "Enter a four-digit school year.");
      if (!levels.some((level) => level === body.level)) throw new LearningError(400, "Choose a valid level.");
      const profile = { name, level: body.level, year, updatedAt: FieldValue.serverTimestamp() };
      if (body.learnerId === undefined) tx.create(learner, profile);
      else {
        if (!(await tx.get(learner)).exists) throw new LearningError(404, "Learner not found.");
        tx.update(learner, profile);
      }
      return { id: learner.id };
    }
    const profile = await tx.get(learner);
    if (!profile.exists) throw new LearningError(404, "Learner not found.");
    const plan = learner.collection("plan");
    if (action === "plan") {
      const from = date(body.from);
      const to = date(body.to);
      if (+new Date(to) - +new Date(from) !== 6 * 86400000) throw new LearningError(400, "Choose a seven-day week.");
      const entries = await tx.get(plan.where("day", ">=", from).where("day", "<=", to).orderBy("day"));
      return { entries: entries.docs.map((item) => ({ id: item.id, ...item.data(), updatedAt: undefined })) };
    }
    const day = date(body.day);
    const assignment = plan.doc(`${day}-${gardenLesson.version}`);
    const current = await tx.get(assignment);
    if (action === "schedule") {
      if (profile.get("level") !== "Year 4" || day.slice(0, 4) !== profile.get("year")) {
        throw new LearningError(400, "Choose a date in this Year 4 learner's school year.");
      }
      if (!current.exists) tx.create(assignment, {
        day, version: gardenLesson.version, title: gardenLesson.title, complete: false,
        score: null, support: "", note: "", mastery: masteryStates[0], followUp: "",
      });
      return { id: assignment.id };
    }
    if (!current.exists) throw new LearningError(404, "Scheduled lesson not found.");
    const score = body.score === "" ? null : Number(field(body.score, /^[0-5]$/, "Score must be between 0 and 5."));
    const complete = field(body.complete, /^(true|false)$/, "Choose a completion status.") === "true";
    const support = field(body.support, /^(|Independent|Prompted)$/, "Choose the support level.");
    const note = field(body.note, /^[\s\S]{0,1500}$/, "Keep the note within 1,500 characters.");
    const mastery = masteryStates.find((state) => state === body.mastery);
    if (!mastery) throw new LearningError(400, "Choose a mastery judgement.");
    const followUp = body.followUp === "" ? "" : date(body.followUp);
    if (followUp && followUp < day) throw new LearningError(400, "Choose a follow-up on or after the lesson.");
    tx.update(assignment, { complete, score, support, note, mastery, followUp, updatedAt: FieldValue.serverTimestamp(), updatedBy: uid });
    return { ok: true };
  });
}
