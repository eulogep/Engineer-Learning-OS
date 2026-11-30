/**
 * FSRS-6 scheduling through ts-fsrs (open-spaced-repetition, MIT), with its published default
 * parameters (21 weights). Deterministic: no interval fuzz, no intra-day learning steps.
 *
 * Like the FSRS-4.5 path, a card's memory is rebuilt from its own review history on demand,
 * so nothing extra is stored and the learner can switch scheduler at any time without
 * resetting or losing review history (MASTER PROMPT §20).
 */
import { createEmptyCard, fsrs, generatorParameters, Rating, type Card, type Grade } from "ts-fsrs";

export const FSRS_6_TARGET_RETENTION = 0.9;
/** Same rule as the FSRS-4.5 replay: repeats within half a day say nothing about forgetting. */
const SAME_SESSION_MS = 43_200_000;

const scheduler = fsrs(generatorParameters({ request_retention: FSRS_6_TARGET_RETENTION, enable_fuzz: false, enable_short_term: false }));

export type Fsrs6Outcome = "FAIL" | "PARTIAL" | "SUCCESS";
export type Fsrs6Review = Readonly<{ at: number; outcome: Fsrs6Outcome }>;

/** FAIL → Again, PARTIAL (recalled with effort) → Hard, SUCCESS → Good. */
export function fsrs6Grade(outcome: Fsrs6Outcome): Grade {
  return outcome === "FAIL" ? Rating.Again : outcome === "PARTIAL" ? Rating.Hard : Rating.Good;
}

/** Card state after replaying the history in time order; null when never reviewed. */
export function fsrs6CardFromHistory(history: readonly Fsrs6Review[]): Card | null {
  let card: Card | null = null;
  let last = 0;
  for (const review of [...history].filter((entry) => Number.isFinite(entry.at)).sort((a, b) => a.at - b.at)) {
    if (card !== null && review.at - last < SAME_SESSION_MS) continue;
    card = scheduler.next(card ?? createEmptyCard(new Date(review.at)), new Date(review.at), fsrs6Grade(review.outcome)).card;
    last = review.at;
  }
  return card;
}

/** Whole days until the next review (at least one). */
export function fsrs6IntervalDays(history: readonly Fsrs6Review[]): number {
  const card = fsrs6CardFromHistory(history);
  return card ? Math.max(1, card.scheduled_days) : 1;
}

/** Predicted recall probability of a card at a given time. */
export function fsrs6Retrievability(card: Card, at: number): number {
  return scheduler.retrievability(card, new Date(at));
}

/** Next card state after one review (used by the replay). */
export function fsrs6Next(card: Card | null, at: number, outcome: Fsrs6Outcome): Card {
  return scheduler.next(card ?? createEmptyCard(new Date(at)), new Date(at), fsrs6Grade(outcome)).card;
}
