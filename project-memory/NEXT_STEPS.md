# Prochaines étapes

Ordre recommandé. Terminer le parcours vertical avant d'ouvrir de nouveaux modules (MASTER PROMPT §37).

1. **T-ELOS-001 — Rattacher les documents aux matières** (`learning-studio` ↔ `Subject` / `Chapter`).
2. **T-ELOS-002 — Séance → exercice → preuve.** Évaluer la reprise du couple `problem` / `conclude` de LearnHarness (ADR-0004 C+, avec attribution).
3. **T-ELOS-003 — Persistance SQLite du cursus** (migration additive : **validation explicite requise**).
4. **T-ELOS-004 — FSRS-6** via `ts-fsrs` (MIT) : tests de dates, de fuseaux et de changement d'heure.
5. **T-ELOS-005 — Durcissement** : `proxy.ts` (origine sur `/api`), en-têtes de sécurité, secret scanner en CI.
6. **T-ELOS-006 — Modèle de maîtrise v1** (§16).
7. **T-ELOS-007 — Conformité AGPL complète** : SBOM, licences non npm, lien source lié au commit du build.
8. Test E2E de `/academic` aux largeurs du §27 et accessibilité.

Décisions du titulaire en attente : récupération des données locales (B2), scripts d'installation npm (B3), nom du produit (R3).
