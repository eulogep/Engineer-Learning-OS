# Tâches

| ID | Tâche | Statut |
|---|---|---|
| T-ELOS-000 | Phase 0 : audit upstream, licence, sécurité, risques, fonctionnalités, baseline | VERIFIED |
| T-ELOS-00A | Domaine `academic-management` + `/academic` | VERIFIED : unitaires, E2E navigateur, accessibilité, largeurs mobiles |
| T-ELOS-00B | Passage en AGPL-3.0-only | VERIFIED pour le code npm ; SBOM et composants non npm restants (T-ELOS-007) |
| T-ELOS-00C | Récupération hors iCloud | VERIFIED pour le code ; données privées : voir BLOCKERS B2 |
| T-ELOS-001 | Rattacher les documents aux matières | VERIFIED (fusionnée dans `main`) |
| T-ELOS-002 | Séance → exercice → preuve | VERIFIED (fusionnée dans `main`) |
| T-ELOS-003 | Persistance SQLite du cursus et de l'entraînement | VERIFIED (fusionnée dans `main` ; migration appliquée en local avec accord du propriétaire) |
| T-ELOS-004 | FSRS-6 via `ts-fsrs` | VERIFIED (fusionnée dans `main`, ADR-0009) ; non mesuré sur les historiques publics |
| T-ELOS-005 | `proxy.ts`, en-têtes, secret scanner | VERIFIED (fusionnée dans `main`) ; CSP complète : branche `feat/csp-full` (ADR-0010) |
| T-ELOS-006 | Modèle de maîtrise v1 | PARTIAL : `chapter-mastery-v1` (QCM, ADR-0006) ; difficulté, indices et transfert restent à couvrir |
| T-ELOS-007 | Conformité AGPL complète | NOT STARTED |
| T-ELOS-008 | Projeter les preuves de chapitre vers l'historique canonique (`learning-history`) | NOT STARTED (ADR-0006) |
| T-ELOS-009 | Exercices au-delà du QCM : questions ouvertes avec grille, indices gradués, contestations (§17, §19) | VERIFIED (fusionnée dans `main`) |
| T-ELOS-010 | Exercices d'application (calcul, étude de cas, code) avec correction vérifiable : seuls capables d'atteindre « Application autonome » | NOT STARTED |
