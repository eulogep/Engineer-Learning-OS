# ADR-0006 — Entraînement par chapitre, preuves et estimation de maîtrise

- Statut : `ACCEPTED`
- Date : 2026-11-29
- Ticket : T-ELOS-002
- Source : MASTER PROMPT §13, §15, §16, §17, §24 ; ADR-0001, ADR-0004 (C+), ADR-0005

## Contexte

Le parcours vertical demande : *chapitre → séance → exercice → correction → preuve → compétence*. ELOS dispose déjà :

- d'un générateur de QCM cités à partir des documents de l'apprenant (`learning-studio/chapter-practice.ts`), qui produit des « matériaux dérivés » sans valeur de preuve ;
- d'un registre de preuves canonique (`learning-records`) synchronisé avec l'historique (`learning-history`). Sa liste de compétences est **fermée** (`CompetencyId`), et ses schémas sont validés côté synchronisation.

Les matières et chapitres du cursus sont créés par l'apprenant : ils n'ont pas de place dans cette liste fermée.

## Décision

1. **Notions clés par chapitre** (schéma v3 du cursus, migration additive) : saisies par l'apprenant, elles pilotent le générateur.
2. **Nouveau module `src/modules/chapter-mastery/`**, pur et sans dépendance au Studio ni au registre canonique. Il gère :
   - les **séances** : la bonne réponse de chaque question est fixée au démarrage, avant toute réponse (pattern « problem / conclude » de LearnHarness, réimplémenté) ; une réponse validée est immuable ; une seule séance active par chapitre, reprise possible ;
   - les **preuves** (`ChapterEvidence`) : générées à la fin de la séance ; `skill: RECOGNITION`, `evaluationMethod: DETERMINISTIC_CHOICE`, `assistance: NONE`, documents sources. **Une séance abandonnée compte les réponses déjà données** : quitter après une erreur ne permet pas de la masquer ;
   - l'**estimation** `chapter-mastery-v1`.
3. **Composition** `src/main/chapter-practice.ts` : documents rattachés au chapitre ou à la matière → notions → `chapterSourceQuiz` → questions de séance. Aucune question inventée : si les sources ne permettent rien, le motif est affiché (`NO_NOTIONS`, `NO_DOCUMENTS`, `NO_QUESTIONS`).
4. **UI** : niveau de maîtrise et bouton « S'entraîner » sur chaque chapitre de `/academic` ; séance sur `/academic/practice` (client uniquement).

## Modèle `chapter-mastery-v1`

| Élément | Règle |
|---|---|
| Aucune preuve | `NOT_EVALUATED`, confiance `NONE` (jamais 0 %) |
| Précision récente | Bonnes réponses / réponses sur les **3 dernières séances** |
| Niveau | < 50 % → Découverte ; 50–79 % → En acquisition ; ≥ 80 % → Compréhension partielle |
| Plafond | Des QCM ne montrent que la **reconnaissance** : « Application autonome » et « Transfert démontré » sont inaccessibles avec ces preuves, et le plafond est affiché |
| Rétention | Séance ≥ 80 % au moins 7 jours après la première séance ≥ 80 % |
| Confiance | < 5 réponses : faible ; < 15 réponses ou 1 seule séance : moyenne ; sinon élevée |

Chaque estimation porte sa version et ses raisons en clair. Les seuils sont des valeurs de départ non calibrées : toute modification incrémente la version (MASTER PROMPT §16, §24).

## Pourquoi pas le registre canonique tout de suite

L'ouvrir à des compétences dynamiques touche la liste fermée, les schémas de l'historique canonique, sa classification et la synchronisation Supabase. C'est une modification transversale qui mérite son propre ticket. **Suite prévue** : projeter les `ChapterEvidence` vers l'historique canonique (événements additifs), une fois le format validé.

## Limites

- Stockage local (`localStorage`, clé `engineer-learning-os:chapter-mastery:v1`), non inclus dans l'export du cursus.
- QCM uniquement : pas d'indices gradués, pas de questions ouvertes ni de Feynman dans la séance (MASTER PROMPT §17, à venir).
- La qualité des questions dépend des notions saisies et des documents rattachés.

## Rollback

Module, composition et route sont additifs. Le schéma v3 du cursus reste lisible : les notions sont simplement ignorées si l'UI est retirée.
