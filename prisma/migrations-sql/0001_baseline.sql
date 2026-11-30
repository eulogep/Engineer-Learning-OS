-- 0001 — Baseline: the Daily English tables as created before versioned migrations existed.
-- Idempotent on purpose: databases bootstrapped by the former script already have them.
CREATE TABLE IF NOT EXISTS "Word" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "word" TEXT NOT NULL,
  "translation" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'general',
  "personalSentence" TEXT,
  "mentalImage" TEXT,
  "emotion" TEXT,
  "status" TEXT NOT NULL DEFAULT 'nouveau',
  "nextReviewDate" DATETIME,
  "lastUsedAt" DATETIME,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS "SpeakingSession" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "audioUrl" TEXT,
  "transcription" TEXT,
  "correctedText" TEXT,
  "feedback" TEXT,
  "repeated" BOOLEAN NOT NULL DEFAULT false,
  "durationSeconds" INTEGER,
  "repeatDurationSeconds" INTEGER,
  "wordsUsedJson" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS "DailyMission" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "date" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "wordIdsJson" TEXT NOT NULL,
  "personalSentencesJson" TEXT NOT NULL,
  "speakingSessionId" TEXT,
  "completed" BOOLEAN NOT NULL DEFAULT false,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);
