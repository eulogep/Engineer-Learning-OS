# Prochaines étapes

Ordre recommandé. Terminer le parcours vertical avant d'ouvrir de nouveaux modules (MASTER PROMPT §37).

**Produit et UX (addendum du 2026-11-30, `docs/product/`)** : page Progrès par matière et chapitre (A6), cartes d'examen sans action sur Apprendre (A7), tutoiement de « Mon cursus » (A8), démarrage guidé (A9, `ONBOARDING.md`), Studio simplifié (A10), puis tests utilisateurs (`USER_TEST_PROTOCOL.md`).

1. **Fusionner la #41** (SQLite, T-ELOS-003). #35, #36 (via #38), #37 et #39 (via #39) et #40 sont dans `main` depuis le 2026-11-30.
2. **T-ELOS-004 — FSRS-6** via `ts-fsrs` (MIT) : tests de dates, de fuseaux et de changement d'heure.
3. **CSP complète** (scripts et styles avec nonces, workers pdf.js, service worker, WebAssembly) : suite de T-ELOS-005.
4. **Export / import** : inclure l'entraînement dans l'export JSON et permettre de restaurer une version depuis l'historique SQLite (50 révisions).
5. **T-ELOS-008 — Preuves de chapitre → historique canonique** (événements additifs, ADR-0006).
6. **T-ELOS-010 — Exercices d'application** (calcul, étude de cas, code) avec correction vérifiable, seuls capables de dépasser « Compréhension partielle ».
7. **T-ELOS-007 — Conformité AGPL complète** : SBOM, licences non npm, lien source lié au commit du build.
8. Proposer, à l'import d'un document dans le Studio, de le rattacher directement à une matière du cursus.

Décisions du titulaire en attente : récupération des données locales (B2), scripts d'installation npm (B3), nom du produit (R3).
