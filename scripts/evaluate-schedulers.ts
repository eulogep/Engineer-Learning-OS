// Replays real review logs (open-spaced-repetition fsrs-dataset TSV format, MIT)
// through the ELOS scheduler evaluator: FSRS-4.5 and FSRS-6 default weights vs the
// current ELOS Leitner ladder. Usage:
//   node --experimental-strip-types --import ./tests/register-loader.mjs scripts/evaluate-schedulers.ts <file.tsv>...
// Data files are not versioned; download them from
// https://huggingface.co/datasets/open-spaced-repetition/fsrs-dataset (folder v4).
import { readFileSync } from "node:fs";
import path from "node:path";
import { replaySchedulers, type ReviewEvent } from "../src/modules/scientific-pedagogy/replay.ts";

function parse(file: string): ReviewEvent[] {
  const [header, ...lines] = readFileSync(file, "utf8").trim().split("\n");
  const columns = header.split("\t");
  const at = columns.indexOf("review_time");
  const card = columns.indexOf("card_id");
  const rating = columns.indexOf("review_rating");
  if (at < 0 || card < 0 || rating < 0) throw new Error(`Unexpected columns in ${file}`);
  return lines.map((line) => {
    const cells = line.split("\t");
    const grade = Number(cells[rating]);
    // Anki rating 1 = "Again" (forgotten); 2–4 = recalled. FSRS-6 also receives Hard (2).
    return { itemId: cells[card], at: Number(cells[at]), success: grade > 1, outcome: grade <= 1 ? "FAIL" : grade === 2 ? "PARTIAL" : "SUCCESS" };
  });
}

const rows = process.argv.slice(2).map((file) => ({ user: path.basename(file).replace(/\.tsv$/, ""), report: replaySchedulers(parse(file)) }));
const wins = { FSRS_4_5: 0, FSRS_6: 0 };
const totals = { CURRENT_V1: { logLoss: 0, brier: 0 }, FSRS_4_5: { logLoss: 0, brier: 0 }, FSRS_6: { logLoss: 0, brier: 0 } };
let predictions = 0;
console.log("user\tpredictions\tobserved\tLeitner logloss\tFSRS-4.5 logloss\tFSRS-6 logloss\tLeitner brier\tFSRS-4.5 brier\tFSRS-6 brier");
for (const { user, report } of rows) {
  const byId = Object.fromEntries(report.scores.map((score) => [score.scheduler, score]));
  const [leitner, fsrs45, fsrs6] = [byId.CURRENT_V1, byId.FSRS_4_5, byId.FSRS_6];
  if (fsrs45.logLoss < leitner.logLoss) wins.FSRS_4_5 += 1;
  if (fsrs6.logLoss < leitner.logLoss) wins.FSRS_6 += 1;
  for (const score of report.scores) {
    totals[score.scheduler].logLoss += score.logLoss * score.predictions;
    totals[score.scheduler].brier += score.brier * score.predictions;
  }
  predictions += report.predictions;
  console.log([user, report.predictions, leitner.observedRecall, leitner.logLoss, fsrs45.logLoss, fsrs6.logLoss, leitner.brier, fsrs45.brier, fsrs6.brier].join("\t"));
}
const weighted = (scheduler: keyof typeof totals, metric: "logLoss" | "brier") => (totals[scheduler][metric] / predictions).toFixed(4);
console.log(
  `\nweighted over ${predictions} predictions — logloss: Leitner ${weighted("CURRENT_V1", "logLoss")} / FSRS-4.5 ${weighted("FSRS_4_5", "logLoss")} / FSRS-6 ${weighted("FSRS_6", "logLoss")} · brier: Leitner ${weighted("CURRENT_V1", "brier")} / FSRS-4.5 ${weighted("FSRS_4_5", "brier")} / FSRS-6 ${weighted("FSRS_6", "brier")}`,
);
console.log(`lower log-loss than Leitner: FSRS-4.5 for ${wins.FSRS_4_5}/${rows.length} users, FSRS-6 for ${wins.FSRS_6}/${rows.length} users`);
