# Journal des décisions

Ne jamais effacer une entrée. Pour revenir sur une décision, ajouter une entrée qui la remplace.

| Date | Décision | Statut | Référence |
|---|---|---|---|
| 2026-08-11 | Faire évoluer le monolithe modulaire existant | ACCEPTED | ADR-0001 |
| 2026-08-11 | Profil local unique, écoute en loopback, aucune exposition réseau en V1 | ACCEPTED_FOR_V1 | ADR-0002 |
| 2026-08-11 | Persistance Supabase en mode « shadow » | voir ADR | ADR-0003 |
| 2026-11-29 | LearnHarness : patterns uniquement, pour rester propriétaire | SUPERSEDED (même jour) | ADR-0004 rév. 1 |
| 2026-11-29 | **Passage du produit en AGPL-3.0-only**, décidé par le titulaire | ACCEPTED | ADR-0004 rév. 2, `docs/legal/AGPL_COMPLIANCE.md` |
| 2026-11-29 | Stratégie C+ : ELOS reste l'hôte ; reprise ciblée de code LearnHarness avec attribution ; pas de fork complet pour l'instant | ACCEPTED | ADR-0004 rév. 2 |
| 2026-11-29 | FSRS-6 via `ts-fsrs` (MIT) de préférence | PROPOSED (à évaluer) | ADR-0004 |
| 2026-11-29 | Domaine `academic-management` : règles de notation fournies par l'apprenant, `NOT_COMPUTABLE` sinon | ACCEPTED | ADR-0005 |
| 2026-11-29 | Dépôt de travail déplacé hors d'iCloud (`~/Developer/Engineer-Learning-OS`) | ACCEPTED (demande du titulaire) | CURRENT_STATE |
| 2026-11-29 | Licences « source available » interdites dans les dépendances ; `@mdxeditor/editor` retiré | ACCEPTED | THIRD_PARTY_NOTICES |
| 2026-11-29 | Nom du produit inchangé en attendant la décision du titulaire | PENDING_OWNER | RISK_REGISTER R3 |
| 2026-11-29 | `project-memory/` versionné (MASTER PROMPT §38), **sans données personnelles, chemins locaux ni secrets** ; les rapports d'agent restent locaux (AGENTS.md) | ACCEPTED | Ce journal |
| 2026-11-29 | Preuves de chapitre dans un module dédié `chapter-mastery` (pas dans le registre canonique fermé) ; modèle `chapter-mastery-v1` plafonné à « Compréhension partielle » pour des QCM | ACCEPTED | ADR-0006 |
| 2026-11-30 | Questions ouvertes corrigées par grille déterministe ; indices à crédit dégressif ; contestations sans effet sur le score ; `chapter-mastery-v2` ; plafond maintenu (expliquer ≠ appliquer) | ACCEPTED | ADR-0006 rév. 2 |
| 2026-11-30 | Cursus et entraînement persistés dans SQLite comme agrégats validés avec révision serveur et historique (50) ; migrations SQL versionnées avec sauvegarde vérifiée ; `localStorage` en cache, la base gagne les conflits et la copie locale est conservée | ACCEPTED (migration autorisée par le propriétaire) | ADR-0008 |
| 2026-11-30 | Garde `/api` (hôtes autorisés, origine) et en-têtes de sécurité ; CSP complète différée | ACCEPTED | ADR-0007 |
| 2026-11-30 | FSRS-6 via `ts-fsrs` (MIT), expérimental, Leitner reste le défaut | ACCEPTED | ADR-0009 |
| 2026-11-30 | CSP complète sans nonce ; `connect-src` limité (application, Hugging Face, Supabase configuré) ; `eval` seulement pour les workers empaquetés ; Zod en mode jitless | ACCEPTED | ADR-0010 |
| 2026-11-30 | Navigation à 5 entrées (Accueil, Mes cours, Apprendre, Réviser, Progrès), pas de « Planning » tant qu'il n'existe pas ; tutoiement ; bloc d'accueil « Aujourd'hui » déterministe sur les données de l'apprenant ; promesses limitées à la matrice fonctionnalité → preuve | ACCEPTED | `docs/product/` |
