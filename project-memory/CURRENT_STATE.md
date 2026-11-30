# État actuel du projet

> À lire au début de chaque session, avec `DECISIONS.md` et `NEXT_STEPS.md`.
> Ne contient ni secret ni donnée personnelle.

Dernière mise à jour : 2026-11-29

## Base de données locale

- `prisma/dev.db` (ignorée par Git), `DATABASE_URL="file:./dev.db"` dans `.env.local`. Migrations : `npm run db:setup:local` (0001 baseline, 0002 learner_documents, appliquées le 2026-11-30). Sauvegardes avant migration dans `prisma/backups/`.

## Emplacement

- Dépôt de travail : `~/Developer/Engineer-Learning-OS` (**hors iCloud**), cloné depuis `github.com/eulogep/Engineer-Learning-OS` (public).
- L'ancienne copie de travail, synchronisée par iCloud Drive, a été vidée par iCloud le 2026-11-29. Ne jamais travailler dans un dossier synchronisé par iCloud.

## Produit

- **Engineer Learning OS** (ELOS), v0.3.0, **AGPL-3.0-only** depuis le 2026-11-29 (ADR-0004 révision 2).
- Le MASTER PROMPT (`MASTER PROMPT — EULOGE LEARNING OS/`, conservé hors dépôt) fixe la cible « Euloge Learning OS ». Le renommage reste à décider (R3).
- Architecture : monolithe modulaire Next.js 16 / React 19 / TypeScript, local-first (ADR-0001, ADR-0002).

## Phases (MASTER PROMPT §37)

| Phase | Statut | Détail |
|---|---|---|
| 0 — Audit | `VERIFIED` | `docs/audit/`, ADR-0004 ; baseline : typecheck 0, lint 0, 742/742 tests dans le nouvel emplacement |
| 1 — Fondation | `VERIFIED` (antérieure) | Shell, modules, CI |
| 2 — Parcours vertical | `VERIFIED` (en local, non fusionné) | Matière → documents rattachés → notions → séance de QCM cités → preuve → maîtrise estimée (`/academic`, `/academic/practice`) |
| 3 à 8 | `NOT STARTED` au sens du MASTER PROMPT | Nombreuses briques existantes (`docs/audit/FEATURE_MAPPING.md`) |

## Branches

- `feat/sqlite-persistence` (part de `feat/open-recall-hints`, PR vers `main`) : cursus et entraînement persistés dans SQLite, migrations versionnées avec sauvegarde, synchronisation navigateur (T-ELOS-003, ADR-0008).
- `feat/security-hardening` (PR #40, depuis `main`) : garde `/api` et en-têtes de sécurité (T-ELOS-005, ADR-0007).
- `feat/open-recall-hints` (PR #39 vers `main`, porte aussi les #36 et #37) : questions ouvertes, indices gradués, contestations, `chapter-mastery-v2` (T-ELOS-009).
- `feat/chapter-practice-evidence` (PR #37, empilée sur `feat/academic-documents`) : entraînement par chapitre, preuves et estimation de maîtrise (T-ELOS-002, ADR-0006).
- `feat/academic-documents` (PR #36, CI verte, empilée sur la suivante) : rattachement des documents du Studio aux matières et chapitres (T-ELOS-001).

- `feat/master-prompt-phase0` (PR #35, CI verte) : domaine `academic-management`, `/academic`, correction du point d'entrée MCP, passage en AGPL, retrait de `@mdxeditor/editor`, docs d'audit et juridiques, `project-memory/`.
