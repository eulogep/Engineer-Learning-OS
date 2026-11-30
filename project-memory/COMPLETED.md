# Terminé

Une entrée n'apparaît ici qu'avec une preuve (test, commande ou fichier).

| Date | Élément | Preuve |
|---|---|---|
| 2026-11-29 | Domaine `academic-management` (types, mutations, moyennes, priorités, recherche) | `tests/unit/academic-management/core.test.ts` : 24 tests verts |
| 2026-11-29 | Persistance, export et import du cursus | `tests/unit/academic-management/persistence.test.ts` : 9 tests verts |
| 2026-11-29 | Exclusion Git du dossier des documents universitaires | `git check-ignore -v "cours université"` → `.gitignore:151` |
| 2026-11-29 | Documents d'audit et ADR-0004 / ADR-0005 | `docs/audit/*.md`, `docs/architecture/decisions/` |
| 2026-11-29 | Dépôt recloné hors d'iCloud (`~/Developer/Engineer-Learning-OS`), travail de la session réappliqué | `git diff --stat` : 3 fichiers modifiés comme prévu, plus les nouveaux fichiers |
| 2026-11-29 | Baseline complète dans le nouvel emplacement | typecheck exit 0 ; lint exit 0 ; `test:ci` 742/742 |
| 2026-11-29 | Point d'entrée MCP corrigé (chemins avec espaces ou `~`) | Tests `tests/integration/mcp/elos-server.test.ts` verts dans la suite complète |
| 2026-11-29 | Passage en AGPL-3.0-only | `LICENSE` identique au texte FSF (SHA-256 vérifié), `NOTICE`, `THIRD_PARTY_NOTICES.md`, `docs/legal/*`, lien « Code source » |
| 2026-11-29 | Retrait de `@mdxeditor/editor` (inutilisé, tirait une licence non libre) | `npm ls @codesandbox/nodebox` → vide |
| 2026-11-29 | T-ELOS-001 : rattachement des documents du Studio aux matières et chapitres, schéma v2 avec migration, `/studio?doc=` | 13 tests unitaires ; E2E navigateur (création → rattachement → ouverture dans le Studio, contrôle négatif, absence de copie du contenu, largeurs 320 à 768 px) |
| 2026-11-29 | T-ELOS-002 : notions par chapitre (schéma v3), module `chapter-mastery` (séances, preuves, `chapter-mastery-v1`), `/academic/practice` | 27 tests unitaires ; E2E navigateur : séance complète, réponse attendue cachée avant validation, preuve enregistrée, estimation affichée, largeurs 320 à 768 px |
| 2026-11-30 | T-ELOS-009 : questions ouvertes (grille d'idées clés), indices gradués, contestations, stockage v2 avec migration, `chapter-mastery-v2` | 30 tests unitaires du module ; E2E navigateur : indice, explication non acquise contestée, explication réussie, preuve (indices, compétence explication) et contestation enregistrées, score inchangé |
| 2026-11-30 | T-ELOS-003 : migrations SQL versionnées (0001, 0002) avec sauvegarde vérifiée, tables `LearnerDocument` et `LearnerDocumentRevision`, API `/api/learner-store/[key]`, synchronisation navigateur ; migration appliquée à `prisma/dev.db` | 20 tests unitaires ; 3 tests d'intégration SQLite/Prisma ; 2 tests navigateur (base → navigateur vierge, mode sans base) |
| 2026-11-30 | T-ELOS-004 : FSRS-6 (ts-fsrs) dans le Studio, le rejeu, l'outil MCP et le script d'évaluation | 11 tests unitaires (fuseaux, changements d'heure, intervalles épinglés) |
| 2026-11-30 | CSP complète (ADR-0010) | 6 tests unitaires ; test Chrome : aucune violation sur 17 routes, eval et exfiltration bloqués |
