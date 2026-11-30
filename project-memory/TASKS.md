# Tâches

| ID | Tâche | Statut |
|---|---|---|
| T-ELOS-000 | Phase 0 : audit upstream, licence, sécurité, risques, fonctionnalités, baseline | VERIFIED |
| T-ELOS-00A | Domaine `academic-management` + `/academic` | VERIFIED : unitaires, E2E navigateur, accessibilité, largeurs mobiles |
| T-ELOS-00B | Passage en AGPL-3.0-only | VERIFIED pour le code npm ; SBOM et composants non npm restants (T-ELOS-007) |
| T-ELOS-00C | Récupération hors iCloud | VERIFIED pour le code ; données privées : voir BLOCKERS B2 |
| T-ELOS-001 | Rattacher les documents aux matières | VERIFIED (branche `feat/academic-documents`, non fusionnée) |
| T-ELOS-002 | Séance → exercice → preuve | VERIFIED (branche `feat/chapter-practice-evidence`, non fusionnée) |
| T-ELOS-003 | Persistance SQLite du cursus et de l'entraînement | VERIFIED (branche `feat/sqlite-persistence`, non fusionnée ; migration appliquée en local avec accord du propriétaire) |
| T-ELOS-004 | FSRS-6 via `ts-fsrs` | NOT STARTED |
| T-ELOS-005 | `proxy.ts`, en-têtes, secret scanner | VERIFIED (PR #40) ; CSP complète restante |
| T-ELOS-006 | Modèle de maîtrise v1 | PARTIAL : `chapter-mastery-v1` (QCM, ADR-0006) ; difficulté, indices et transfert restent à couvrir |
| T-ELOS-007 | Conformité AGPL complète | NOT STARTED |
| T-ELOS-008 | Projeter les preuves de chapitre vers l'historique canonique (`learning-history`) | NOT STARTED (ADR-0006) |
| T-ELOS-009 | Exercices au-delà du QCM : questions ouvertes avec grille, indices gradués, contestations (§17, §19) | VERIFIED (branche `feat/open-recall-hints`, non fusionnée) |
| T-ELOS-010 | Exercices d'application (calcul, étude de cas, code) avec correction vérifiable : seuls capables d'atteindre « Application autonome » | NOT STARTED |
