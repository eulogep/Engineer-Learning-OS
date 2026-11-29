# Correspondance des fonctionnalités : MASTER PROMPT ↔ ELOS ↔ LearnHarness

Légende pour LearnHarness : `PATTERN` = idée à reprendre (en code avec attribution depuis le passage en AGPL, ADR-0004 rév. 2) · `NON` = ne pas intégrer · `—` = absent upstream.
L'état ELOS reflète le code constaté le 2026-11-29. Il ne garantit pas une conformité complète à la Definition of Done.

| § | Capacité | État ELOS (module) | LearnHarness | Décision |
|---|---|---|---|---|
| 10 | Espace universitaire éditable (années, semestres, matières, coefficients, notes, moyennes) | **Ajouté le 2026-11-29** : `academic-management` + `/academic` (local). Avant : registre statique `current-semester` | — | Étendre : persistance SQLite, lien vers les documents et les preuves |
| 11 | Pipeline documentaire PDF (extraction, OCR, pages, citations) | Présent : `document-extraction` (pdf.js, Docling, cache, politique OCR), `learning-studio` (bibliothèque, OCR navigateur, annotations, citations vérifiées) | Import notes/PDF sans OCR | Réutiliser l'existant ; `PATTERN` pour les limites d'upload (taille, en-tête `%PDF-`, octet nul) |
| 12 | RAG pédagogique (lexical, citations vérifiées) | Partiel : `learning-studio/core.ts` (recherche lexicale, `answerFromSources`, `verifyCitation`) | Pas de RAG vectoriel ; contexte par sélection explicite | Étendre : index persistant, filtre par matière, suppression des index dérivés |
| 13 | Moteur adaptatif (diagnostic → plan → enseignement → vérification) | Partiel : `scientific-pedagogy`, `mission-runtime`, `practice` du studio | Prober / Teacher / plan DAG / une vérification par étape | `PATTERN` : priorité de la phase 3 |
| 14 | Modes (Comprendre, Socratique, Feynman, Examen…) | Partiel : `socraticPrompt`, `feynmanFeedback`, examen blanc dans `learning-studio` | Teacher / Practice / side chat | Étendre ; vérifier que chaque mode a un comportement distinct |
| 15 | Knowledge graph | Partiel : `visual-learning`, `competency-map` (vide), carte de compétences des labs | Propositions + chaînes, extraction et fusion déterministe, canvas xyflow | `PATTERN` : séparer propositions et maîtrise |
| 16 | Compétences fondées sur des preuves | Présent : `learning-records` (`NOT_SEEN` / `PRACTICED` / `VERIFIED`, preuves immuables), `learning-history` (journal canonique) | Résultats de pratique = preuve de session | Étendre : facteurs (difficulté, autonomie, indices, rétention), incertitude, modèle versionné |
| 17 | TD et exercices (indices gradués) | Partiel : `practice-engine` (vide), `chapter-practice`, `deep-mastery` | `problem` / `conclude`, solution fixée avant la réponse | `PATTERN` pour l'engagement de la solution |
| 18 | TP et laboratoires isolés | Partiel : `cs-labs` (scénarios, sans exécution de code arbitraire) | Démos via navigateur Electron | Ne pas activer l'exécution tant qu'une sandbox n'existe pas (§18) |
| 19 | Examens | Partiel : `learning-studio/exam.ts`, `exam-scope.ts`, `held-out-excel` | — | Étendre : annales, barèmes, rapport |
| 20 | Flashcards et répétition espacée | Présent : `review-engine`, `learning-studio` (`CURRENT_V1` / `FSRS_4_5`) | FSRS-6 (adapté de ts-fsrs, MIT) | Évaluer `ts-fsrs` (MIT) pour FSRS-6 ; ne pas copier le plugin |
| 21 | Planning intelligent | Partiel : `learning-planner` (vide), scripts morning/evening coach | — | À construire après la gestion universitaire (données d'entrée : examens, coefficients) |
| 22-23 | Multi-agents, passerelle fournisseurs | Partiel : `notebooklm` (gate manuelle), MCP `elos-server`, routes Z.ai legacy | Pi multi-fournisseurs, admission bornée, mock en test | `PATTERN` : port fournisseur + mock déterministe + budget |
| 25-27 | Design system, mobile, PWA | Présent : shell responsive, navigation mobile, service worker, page offline | Thèmes | Réutiliser ; tester les largeurs §27 |
| 28-29 | Sécurité et confidentialité | ADR-0002 (local, loopback), threat model T-0006, gate NotebookLM | `proxy.ts`, garde de chemins | `PATTERN` : `proxy.ts` sur `/api` (voir SECURITY_GAP_ANALYSIS) |
| 35 | Backup et restauration | Présent : export, intégrité et récupération de `learning-history`, sauvegarde Daily English | — | Ajouter l'export du cursus (fait) ; tester la restauration complète |

## Priorisation

Le MASTER PROMPT §37 interdit de construire tous les modules en parallèle avant d'avoir stabilisé un premier parcours vertical. ELOS possède déjà la plupart des briques de la phase 2. Le parcours vertical manquant est donc l'**assemblage** suivant :

`Créer une matière (fait) → rattacher un document du studio → séance pédagogique → exercice → correction → preuve → compétence → révision planifiée`.
