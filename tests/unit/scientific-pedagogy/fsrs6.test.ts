import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { describe, it } from "node:test";
import { default_w } from "ts-fsrs";
import { fsrs6CardFromHistory, fsrs6Grade, fsrs6IntervalDays, fsrs6Retrievability, type Fsrs6Review } from "../../../src/modules/scientific-pedagogy/fsrs6.ts";
import { replaySchedulers, type ReviewEvent } from "../../../src/modules/scientific-pedagogy/replay.ts";
import { rateCard, readStudioState, type StudioState } from "../../../src/modules/learning-studio/core.ts";
import { addDays, daysBetween } from "../../../src/modules/daily-english/spaced-review.ts";

const DAY = 86_400_000;
const at = (iso: string) => Date.parse(iso);

describe("FSRS-6 via ts-fsrs", () => {
  it("uses the FSRS-6 default parameters (21 weights)", () => {
    assert.equal(default_w.length, 21);
  });

  it("maps outcomes to Again / Hard / Good", () => {
    assert.deepEqual([fsrs6Grade("FAIL"), fsrs6Grade("PARTIAL"), fsrs6Grade("SUCCESS")], [1, 2, 3]);
  });

  it("is deterministic: reference intervals for a known history (regression pin)", () => {
    // Good, Good, Again, Good, each review on its due date. Pinned with ts-fsrs 6.0.1:
    // a library update that changes scheduling must be noticed and reviewed.
    const history: Fsrs6Review[] = [];
    let time = at("2026-11-01T10:00:00Z");
    const intervals: number[] = [];
    for (const outcome of ["SUCCESS", "SUCCESS", "FAIL", "SUCCESS"] as const) {
      history.push({ at: time, outcome });
      const days = fsrs6IntervalDays(history);
      intervals.push(days);
      time += days * DAY;
    }
    assert.deepEqual(intervals, [3, 14, 2, 5]);
  });

  it("schedules Hard sooner than Good, and a failure sooner still", () => {
    const base: Fsrs6Review[] = [{ at: at("2026-11-01T10:00:00Z"), outcome: "SUCCESS" }];
    const then = at("2026-11-04T10:00:00Z");
    const good = fsrs6IntervalDays([...base, { at: then, outcome: "SUCCESS" }]);
    const hard = fsrs6IntervalDays([...base, { at: then, outcome: "PARTIAL" }]);
    const fail = fsrs6IntervalDays([...base, { at: then, outcome: "FAIL" }]);
    assert.ok(fail < hard && hard < good, `${fail} < ${hard} < ${good}`);
  });

  it("ignores same-session repeats and input order", () => {
    const history: Fsrs6Review[] = [
      { at: at("2026-11-04T10:00:00Z"), outcome: "SUCCESS" },
      { at: at("2026-11-01T10:00:00Z"), outcome: "SUCCESS" },
      { at: at("2026-11-01T10:05:00Z"), outcome: "FAIL" }, // 5 minutes later: same session
    ];
    const clean = [history[1], history[0]];
    assert.equal(fsrs6IntervalDays(history), fsrs6IntervalDays(clean));
    assert.equal(fsrs6CardFromHistory([]), null);
    assert.equal(fsrs6IntervalDays([]), 1);
  });

  it("predicts recall that decays over time", () => {
    const card = fsrs6CardFromHistory([{ at: at("2026-11-01T10:00:00Z"), outcome: "SUCCESS" }]);
    assert.ok(card);
    const soon = fsrs6Retrievability(card, at("2026-11-02T10:00:00Z"));
    const later = fsrs6Retrievability(card, at("2026-12-01T10:00:00Z"));
    assert.ok(soon > later && soon <= 1 && later > 0);
  });

  it("gives the same intervals whatever the machine's timezone", () => {
    // Reviews straddling midnight in many zones and the EU DST change of 2026-10-25.
    const script = `
      import { fsrs6IntervalDays } from "./src/modules/scientific-pedagogy/fsrs6.ts";
      const h = [
        { at: Date.parse("2026-10-23T23:30:00Z"), outcome: "SUCCESS" },
        { at: Date.parse("2026-10-26T00:30:00Z"), outcome: "PARTIAL" },
        { at: Date.parse("2026-11-08T23:59:00Z"), outcome: "SUCCESS" },
        { at: Date.parse("2027-03-27T22:00:00Z"), outcome: "FAIL" },
        { at: Date.parse("2027-03-29T01:00:00Z"), outcome: "SUCCESS" },
      ];
      console.log(JSON.stringify(h.map((_, i) => fsrs6IntervalDays(h.slice(0, i + 1)))));`;
    const run = (tz: string) =>
      execFileSync(process.execPath, ["--input-type=module", "--no-warnings", "-e", script], { env: { ...process.env, TZ: tz }, encoding: "utf8" }).trim();
    const reference = run("UTC");
    for (const tz of ["Europe/Paris", "Pacific/Kiritimati", "America/Los_Angeles", "Asia/Kolkata"]) assert.equal(run(tz), reference, tz);
  });
});

describe("Studio scheduling with FSRS-6", () => {
  const empty: StudioState = { version: 1, reviews: {}, attempts: [], reviewLog: [], scheduler: "FSRS_6" };

  it("schedules whole calendar days across DST changes (EU autumn and spring)", () => {
    for (const [iso, today] of [
      ["2026-10-24T20:00:00Z", "2026-10-24"],
      ["2027-03-27T20:00:00Z", "2027-03-27"],
    ] as const) {
      const state = rateCard(empty, "card-1", "SUCCESS", new Date(iso), today);
      const review = state.reviews["card-1"];
      const expected = fsrs6IntervalDays([{ at: Date.parse(iso), outcome: "SUCCESS" }]);
      assert.equal(daysBetween(today, review.nextReviewDay!), expected, iso);
      assert.equal(review.nextReviewDay, addDays(today, expected));
    }
  });

  it("keeps the review history when switching scheduler (no reset)", () => {
    let state = rateCard(empty, "card-1", "SUCCESS", new Date("2026-11-01T10:00:00Z"), "2026-11-01");
    state = rateCard(state, "card-1", "PARTIAL", new Date("2026-11-04T10:00:00Z"), "2026-11-04");
    const switched = rateCard({ ...state, scheduler: "CURRENT_V1" }, "card-1", "SUCCESS", new Date("2026-11-06T10:00:00Z"), "2026-11-06");
    assert.equal(switched.reviewLog?.length, 3);
    assert.deepEqual(switched.reviewLog?.map((entry) => entry.outcome), ["SUCCESS", "PARTIAL", "SUCCESS"]);
  });

  it("reads FSRS_6 from saved state and falls back to Leitner for unknown values", () => {
    const storage = (scheduler: string) => ({ getItem: () => JSON.stringify({ version: 1, reviews: {}, attempts: [], scheduler }), setItem: () => undefined });
    assert.equal(readStudioState(storage("FSRS_6")).scheduler, "FSRS_6");
    assert.equal(readStudioState(storage("FSRS_4_5")).scheduler, "FSRS_4_5");
    assert.equal(readStudioState(storage("SOMETHING")).scheduler, "CURRENT_V1");
  });
});

describe("scheduler replay includes FSRS-6", () => {
  it("scores FSRS-6 on the same predictions as the other models", () => {
    const events: ReviewEvent[] = [];
    for (let item = 0; item < 12; item++) {
      for (let review = 0; review < 4; review++) {
        const success = (item + review) % 3 !== 0;
        events.push({ itemId: `i${item}`, at: at("2026-09-01T10:00:00Z") + (review * 3 + item) * DAY, success, outcome: success ? (review === 2 ? "PARTIAL" : "SUCCESS") : "FAIL" });
      }
    }
    const report = replaySchedulers(events);
    assert.deepEqual(report.scores.map((score) => score.scheduler), ["CURRENT_V1", "FSRS_4_5", "FSRS_6"]);
    const fsrs6 = report.scores[2];
    assert.equal(fsrs6.predictions, report.scores[1].predictions);
    assert.ok(fsrs6.meanPredicted > 0 && fsrs6.meanPredicted < 1);
    assert.ok(Number.isFinite(fsrs6.logLoss) && Number.isFinite(fsrs6.brier));
  });
});
