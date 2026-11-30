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

- `main` contient T-ELOS-000 à T-ELOS-005 et T-ELOS-009 (PR #35, #38 à #42 fusionnées le 2026-11-30) : cursus, documents, entraînement, questions ouvertes, sécurité de l'API, SQLite, FSRS-6.
- `feat/csp-full` : CSP complète sans nonce (ADR-0010).
- `feat/carnet-etoile` (PR ouverte, validée par le titulaire) : identité « Carnet étoilé », carte du savoir sur Progrès, accueil et séance restylés (`docs/product/DESIGN_SYSTEM.md`).
