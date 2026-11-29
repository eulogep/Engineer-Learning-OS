import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  addChapter,
  addExamDate,
  chapterSummary,
  createSemester,
  createSubject,
  createYear,
  daysBetween,
  emptyWorkspace,
  isDayKey,
  prioritizeSubjects,
  recordGrade,
  removeGrade,
  searchSubjects,
  semesterAverage,
  setChapterProgress,
  setGradingRules,
  setSubjectStatus,
  subjectAverage,
  updateSubject,
} from "../../../src/modules/academic-management/core.ts";
import type { AcademicWorkspace, DomainContext, MutationResult } from "../../../src/modules/academic-management/types.ts";

function context(): DomainContext {
  let next = 0;
  return { newId: () => `id-${++next}`, now: () => new Date("2026-10-01T08:00:00.000Z") };
}

function ok(result: MutationResult): AcademicWorkspace {
  if (!result.ok) assert.fail(`expected success, got ${JSON.stringify(result.errors)}`);
  return result.workspace;
}

function codes(result: MutationResult): string[] {
  assert.equal(result.ok, false);
  return result.ok ? [] : result.errors.map((error) => error.code);
}

/** Synthetic semester: two subjects, no real course data. */
function fixture() {
  const ctx = context();
  let ws = ok(createYear(emptyWorkspace(), ctx, { label: "Année test", startsOn: "2026-09-01", endsOn: "2027-08-31" }));
  const yearId = ws.years[0].id;
  ws = ok(createSemester(ws, ctx, { yearId, label: "S1", startsOn: "2026-09-01", endsOn: "2027-01-31" }));
  const semesterId = ws.semesters[0].id;
  ws = ok(createSubject(ws, ctx, { semesterId, title: "Matière Alpha", coefficient: 3, domain: "Réseaux" }));
  ws = ok(createSubject(ws, ctx, { semesterId, title: "Matière Beta", coefficient: 1, code: "BETA-101" }));
  const [alpha, beta] = ws.subjects;
  return { ctx, ws, yearId, semesterId, alphaId: alpha.id, betaId: beta.id };
}

describe("academic management — dates", () => {
  it("validates calendar days strictly", () => {
    assert.equal(isDayKey("2026-02-28"), true);
    assert.equal(isDayKey("2026-02-29"), false);
    assert.equal(isDayKey("2028-02-29"), true);
    assert.equal(isDayKey("2026-13-01"), false);
    assert.equal(isDayKey("26-01-01"), false);
  });

  it("counts days across DST changes without drifting", () => {
    assert.equal(daysBetween("2026-10-24", "2026-10-26"), 2); // EU DST ends 2026-10-25
    assert.equal(daysBetween("2027-03-27", "2027-03-29"), 2); // EU DST starts 2027-03-28
    assert.equal(daysBetween("2026-12-31", "2027-01-01"), 1);
    assert.equal(daysBetween("2026-10-10", "2026-10-01"), -9);
  });
});

describe("academic management — structure", () => {
  it("creates year, semester and subjects and bumps the revision each time", () => {
    const { ws } = fixture();
    assert.equal(ws.revision, 4);
    assert.equal(ws.subjects.length, 2);
    assert.equal(ws.subjects[0].coefficient, 3);
    assert.equal(ws.subjects[1].code, "BETA-101");
  });

  it("refuses invalid ranges and semesters outside their year", () => {
    const { ws, ctx, yearId } = fixture();
    assert.deepEqual(codes(createYear(ws, ctx, { label: "X", startsOn: "2027-01-01", endsOn: "2026-01-01" })), ["END_BEFORE_START"]);
    assert.deepEqual(codes(createSemester(ws, ctx, { yearId, label: "S9", startsOn: "2026-08-01", endsOn: "2026-12-01" })), ["OUTSIDE_YEAR"]);
  });

  it("refuses empty titles, invalid coefficients and duplicate active subjects", () => {
    const { ws, ctx, semesterId } = fixture();
    assert.deepEqual(codes(createSubject(ws, ctx, { semesterId, title: "   " })), ["REQUIRED"]);
    assert.deepEqual(codes(createSubject(ws, ctx, { semesterId, title: "Gamma", coefficient: 0 })), ["INVALID_COEFFICIENT"]);
    assert.deepEqual(codes(createSubject(ws, ctx, { semesterId, title: "matière alpha" })), ["DUPLICATE_SUBJECT"]);
    assert.deepEqual(codes(createSubject(ws, ctx, { semesterId: "missing", title: "Gamma" })), ["UNKNOWN_SEMESTER"]);
  });

  it("keeps an unknown coefficient as null instead of assuming 1", () => {
    const { ws, ctx, semesterId } = fixture();
    const next = ok(createSubject(ws, ctx, { semesterId, title: "Gamma" }));
    assert.equal(next.subjects[2].coefficient, null);
  });

  it("updates a subject without touching unspecified fields", () => {
    const { ws, ctx, alphaId } = fixture();
    const next = ok(updateSubject(ws, ctx, alphaId, { teacher: "Enseignant exemple" }));
    const alpha = next.subjects.find((subject) => subject.id === alphaId);
    assert.equal(alpha?.teacher, "Enseignant exemple");
    assert.equal(alpha?.coefficient, 3);
    assert.equal(alpha?.domain, "Réseaux");
  });

  it("archives reversibly and keeps chapters and grades", () => {
    const { ws: base, ctx, alphaId } = fixture();
    let ws = ok(addChapter(base, ctx, alphaId, { title: "Chapitre 1" }));
    ws = ok(recordGrade(ws, ctx, { subjectId: alphaId, label: "Partiel", value: 12, outOf: 20, kind: "OFFICIAL", recordedOn: "2026-10-01" }));
    ws = ok(setSubjectStatus(ws, ctx, alphaId, "ARCHIVED"));
    assert.equal(searchSubjects(ws).some((subject) => subject.id === alphaId), false);
    assert.equal(searchSubjects(ws, { includeArchived: true }).some((subject) => subject.id === alphaId), true);
    assert.equal(ws.chapters.length, 1);
    assert.equal(ws.grades.length, 1);
    ws = ok(setSubjectStatus(ws, ctx, alphaId, "ACTIVE"));
    assert.equal(ws.subjects.find((subject) => subject.id === alphaId)?.status, "ACTIVE");
  });

  it("refuses to restore an archived subject that would duplicate an active title", () => {
    const { ws: base, ctx, semesterId, alphaId } = fixture();
    let ws = ok(setSubjectStatus(base, ctx, alphaId, "ARCHIVED"));
    ws = ok(createSubject(ws, ctx, { semesterId, title: "Matière Alpha" }));
    assert.deepEqual(codes(setSubjectStatus(ws, ctx, alphaId, "ACTIVE")), ["DUPLICATE_SUBJECT"]);
  });

  it("searches by title, code, domain and filters by semester", () => {
    const { ws, semesterId } = fixture();
    assert.deepEqual(searchSubjects(ws, { query: "beta-1" }).map((subject) => subject.title), ["Matière Beta"]);
    assert.deepEqual(searchSubjects(ws, { query: "réseaux" }).map((subject) => subject.title), ["Matière Alpha"]);
    assert.equal(searchSubjects(ws, { semesterId: "other" }).length, 0);
    assert.equal(searchSubjects(ws, { semesterId }).length, 2);
  });
});

describe("academic management — chapters", () => {
  it("orders chapters and summarises declared progression", () => {
    const { ws: base, ctx, alphaId } = fixture();
    let ws = ok(addChapter(base, ctx, alphaId, { title: "Introduction" }));
    ws = ok(addChapter(ws, ctx, alphaId, { title: "Routage" }));
    assert.deepEqual(ws.chapters.map((chapter) => chapter.order), [1, 2]);
    ws = ok(setChapterProgress(ws, ws.chapters[0].id, "REVIEWED"));
    assert.deepEqual(chapterSummary(ws, alphaId), { total: 2, NOT_STARTED: 1, SEEN_IN_CLASS: 0, STUDIED: 0, REVIEWED: 1 });
  });

  it("does not bump the revision for a no-op progress change", () => {
    const { ws: base, ctx, alphaId } = fixture();
    const ws = ok(addChapter(base, ctx, alphaId, { title: "Introduction" }));
    assert.equal(ok(setChapterProgress(ws, ws.chapters[0].id, "NOT_STARTED")).revision, ws.revision);
  });
});

describe("academic management — averages never invent rules", () => {
  it("reports NOT_COMPUTABLE until the learner configures grading rules", () => {
    const { ws: base, ctx, alphaId } = fixture();
    const ws = ok(recordGrade(base, ctx, { subjectId: alphaId, label: "TP", value: 15, outOf: 20, kind: "OFFICIAL", recordedOn: "2026-10-01" }));
    const result = subjectAverage(ws, alphaId);
    assert.equal(result.status, "NOT_COMPUTABLE");
    assert.equal(result.status === "NOT_COMPUTABLE" && result.reason, "GRADING_RULES_NOT_CONFIGURED");
  });

  it("normalises grades on the configured scale with explicit weights", () => {
    const { ws: base, ctx, alphaId } = fixture();
    let ws = ok(setGradingRules(base, { scale: 20, gradeWeighting: "EXPLICIT_WEIGHTS", passThreshold: 10 }));
    ws = ok(recordGrade(ws, ctx, { subjectId: alphaId, label: "TP", value: 8, outOf: 10, weight: 1, kind: "OFFICIAL", recordedOn: "2026-10-01" }));
    ws = ok(recordGrade(ws, ctx, { subjectId: alphaId, label: "Examen", value: 10, outOf: 20, weight: 3, kind: "OFFICIAL", recordedOn: "2026-10-02" }));
    // (16*1 + 10*3) / 4 = 11.5
    assert.deepEqual(subjectAverage(ws, alphaId), { status: "COMPUTED", value: 11.5, scale: 20, gradeCount: 2, kinds: ["OFFICIAL"] });
  });

  it("refuses a weighted average when a weight is missing", () => {
    const { ws: base, ctx, alphaId } = fixture();
    let ws = ok(setGradingRules(base, { scale: 20, gradeWeighting: "EXPLICIT_WEIGHTS", passThreshold: null }));
    ws = ok(recordGrade(ws, ctx, { subjectId: alphaId, label: "TP", value: 8, outOf: 10, kind: "OFFICIAL", recordedOn: "2026-10-01" }));
    const result = subjectAverage(ws, alphaId);
    assert.equal(result.status === "NOT_COMPUTABLE" && result.reason, "MISSING_GRADE_WEIGHT");
  });

  it("keeps official and estimated grades separate unless both are requested", () => {
    const { ws: base, ctx, alphaId } = fixture();
    let ws = ok(setGradingRules(base, { scale: 20, gradeWeighting: "EQUAL_WEIGHTS", passThreshold: null }));
    ws = ok(recordGrade(ws, ctx, { subjectId: alphaId, label: "Officielle", value: 10, outOf: 20, kind: "OFFICIAL", recordedOn: "2026-10-01" }));
    ws = ok(recordGrade(ws, ctx, { subjectId: alphaId, label: "Estimée", value: 18, outOf: 20, kind: "ESTIMATED", recordedOn: "2026-10-02" }));
    assert.equal(subjectAverage(ws, alphaId).status === "COMPUTED" && (subjectAverage(ws, alphaId) as { value: number }).value, 10);
    const both = subjectAverage(ws, alphaId, ["OFFICIAL", "ESTIMATED"]);
    assert.equal(both.status, "COMPUTED");
    assert.equal(both.status === "COMPUTED" && both.value, 14);
    assert.deepEqual(both.status === "COMPUTED" && [...both.kinds].sort(), ["ESTIMATED", "OFFICIAL"]);
  });

  it("validates grade values against their own scale", () => {
    const { ws, ctx, alphaId } = fixture();
    assert.deepEqual(codes(recordGrade(ws, ctx, { subjectId: alphaId, label: "X", value: 21, outOf: 20, kind: "OFFICIAL", recordedOn: "2026-10-01" })), ["INVALID_VALUE"]);
    assert.deepEqual(codes(recordGrade(ws, ctx, { subjectId: alphaId, label: "X", value: 5, outOf: 0, kind: "OFFICIAL", recordedOn: "2026-10-01" })), ["INVALID_OUT_OF"]);
  });

  it("weights the semester average by subject coefficients and lists ungraded subjects", () => {
    const { ws: base, ctx, semesterId, alphaId, betaId } = fixture();
    let ws = ok(setGradingRules(base, { scale: 20, gradeWeighting: "EQUAL_WEIGHTS", passThreshold: null }));
    ws = ok(recordGrade(ws, ctx, { subjectId: alphaId, label: "A", value: 12, outOf: 20, kind: "OFFICIAL", recordedOn: "2026-10-01" }));
    ws = ok(recordGrade(ws, ctx, { subjectId: betaId, label: "B", value: 16, outOf: 20, kind: "OFFICIAL", recordedOn: "2026-10-01" }));
    ws = ok(createSubject(ws, ctx, { semesterId, title: "Sans note", coefficient: 2 }));
    const result = semesterAverage(ws, semesterId);
    assert.equal(result.status, "COMPUTED");
    if (result.status !== "COMPUTED") return;
    assert.equal(result.value, 13); // (12*3 + 16*1) / 4
    assert.deepEqual(result.ungradedSubjectIds, [ws.subjects[2].id]);
  });

  it("refuses the semester average when a graded subject has no coefficient", () => {
    const { ws: base, ctx, semesterId, alphaId } = fixture();
    let ws = ok(setGradingRules(base, { scale: 20, gradeWeighting: "EQUAL_WEIGHTS", passThreshold: null }));
    ws = ok(updateSubject(ws, ctx, alphaId, { coefficient: null }));
    ws = ok(recordGrade(ws, ctx, { subjectId: alphaId, label: "A", value: 12, outOf: 20, kind: "OFFICIAL", recordedOn: "2026-10-01" }));
    const result = semesterAverage(ws, semesterId);
    assert.equal(result.status === "NOT_COMPUTABLE" && result.reason, "MISSING_SUBJECT_COEFFICIENT");
    assert.deepEqual(result.status === "NOT_COMPUTABLE" && result.subjectIds, [alphaId]);
  });

  it("removes a mistyped grade", () => {
    const { ws: base, ctx, alphaId } = fixture();
    const ws = ok(recordGrade(base, ctx, { subjectId: alphaId, label: "Typo", value: 1, outOf: 20, kind: "OFFICIAL", recordedOn: "2026-10-01" }));
    assert.equal(ok(removeGrade(ws, ws.grades[0].id)).grades.length, 0);
  });

  it("validates grading rules", () => {
    const { ws } = fixture();
    assert.deepEqual(codes(setGradingRules(ws, { scale: null, gradeWeighting: null, passThreshold: 10 })), ["SCALE_REQUIRED"]);
    assert.deepEqual(codes(setGradingRules(ws, { scale: 20, gradeWeighting: null, passThreshold: 25 })), ["INVALID_THRESHOLD"]);
  });
});

describe("academic management — explainable priorities", () => {
  it("ranks an imminent exam first and explains every point", () => {
    const { ws: base, ctx, alphaId, betaId } = fixture();
    let ws = ok(addExamDate(base, ctx, betaId, { label: "Examen Beta", on: "2026-10-04" }));
    ws = ok(addExamDate(ws, ctx, alphaId, { label: "Examen Alpha", on: "2026-11-30" }));
    const [first, second] = prioritizeSubjects(ws, "2026-10-01");
    assert.equal(first.subjectId, betaId);
    assert.equal(first.daysUntilNextExam, 3);
    assert.equal(first.score, first.reasons.reduce((sum, reason) => sum + reason.points, 0));
    assert.ok(first.reasons.some((reason) => reason.code === "EXAM_SOON"));
    // Alpha's exam is beyond the 30-day horizon: no EXAM_SOON reason.
    assert.equal(second.reasons.some((reason) => reason.code === "EXAM_SOON"), false);
  });

  it("ignores past exams and archived subjects", () => {
    const { ws: base, ctx, alphaId, betaId } = fixture();
    let ws = ok(addExamDate(base, ctx, alphaId, { label: "Passé", on: "2026-09-15" }));
    ws = ok(setSubjectStatus(ws, ctx, betaId, "ARCHIVED"));
    const priorities = prioritizeSubjects(ws, "2026-10-01");
    assert.deepEqual(priorities.map((priority) => priority.subjectId), [alphaId]);
    assert.equal(priorities[0].nextExam, null);
  });

  it("flags at-risk averages only when the learner set a threshold", () => {
    const { ws: base, ctx, alphaId } = fixture();
    let ws = ok(setGradingRules(base, { scale: 20, gradeWeighting: "EQUAL_WEIGHTS", passThreshold: null }));
    ws = ok(recordGrade(ws, ctx, { subjectId: alphaId, label: "A", value: 6, outOf: 20, kind: "OFFICIAL", recordedOn: "2026-10-01" }));
    const withoutThreshold = prioritizeSubjects(ws, "2026-10-01").find((priority) => priority.subjectId === alphaId);
    assert.equal(withoutThreshold?.reasons.some((reason) => reason.code === "AT_RISK_AVERAGE"), false);
    ws = ok(setGradingRules(ws, { scale: 20, gradeWeighting: "EQUAL_WEIGHTS", passThreshold: 10 }));
    const withThreshold = prioritizeSubjects(ws, "2026-10-01").find((priority) => priority.subjectId === alphaId);
    assert.equal(withThreshold?.reasons.some((reason) => reason.code === "AT_RISK_AVERAGE"), true);
  });
});
