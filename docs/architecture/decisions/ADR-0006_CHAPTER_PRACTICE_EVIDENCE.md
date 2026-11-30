# ADR-0006 — Entraînement par chapitre, preuves et estimation de maîtrise

- Statut : `ACCEPTED` (révision 2 du 2026-11-30 : questions ouvertes, indices, contestations, modèle v2)
- Date : 2026-11-29
- Tickets : T-ELOS-002, T-ELOS-009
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

## Révision 2 — questions ouvertes, indices gradués, contestations (T-ELOS-009)

- **Questions ouvertes** « Expliquez avec vos mots… », tirées des définitions des documents rattachés. La correction est déterministe : une **grille** de 4 idées clés au plus, extraites de la définition source. On exclut les mots de la notion elle-même (répéter son nom ne rapporte rien) et les mots génériques. Le verdict dépend de la part d'idées couvertes : ≥ 75 % réussi, ≥ 40 % partiel, sinon pas encore acquis. Les idées présentes et manquantes sont affichées, ainsi que la définition de référence.
- **Pas de fuite** : une notion posée en question ouverte est retirée de la génération des QCM, car une question de définition citerait la réponse.
- **Indices gradués** (3 au plus, fixés au démarrage) : QCM, éliminer une option, puis une deuxième, puis donner l'initiale ; question ouverte, nombre d'idées et initiales, puis la moitié des idées, puis la phrase du cours avec les idées masquées. Crédit conservé : 100 %, 75 %, 50 %, 25 % (§16 : autonomie et indices).
- **Contestation** (§19) : enregistrée à part (`contests`, ajout seul), elle ne modifie jamais le score, ce qui empêche l'apprenant de relever seul sa note. Elle réduit la confiance d'un cran et apparaît dans les raisons.
- **Schéma v2** du stockage avec migration v1 → v2 : questions `CHOICE`, crédit déduit de la correction ; preuves de type reconnaissance.
- **Correction d'un engagement antérieur** : expliquer prouve la compréhension, pas l'application. Le plafond « Compréhension partielle » est donc maintenu ; l'explication réussie sans indice devient une **dimension distincte** (« Explication démontrée »).

## Modèle `chapter-mastery-v2` (remplace v1)

| Élément | Règle |
|---|---|
| Crédit par question | QCM juste 1, faux 0 ; question ouverte réussie 1, partielle 0,5, non acquise 0 ; multiplié par le facteur d'indices |
| Score récent | Crédit / réponses sur les 3 dernières séances ; mêmes seuils que v1 (50 %, 80 %) |
| Détail par compétence | Reconnaissance (QCM) et explication (questions ouvertes), score par compétence |
| Explication démontrée | Une séance avec ≥ 2 questions ouvertes, sans indice, à ≥ 80 % du crédit |
| Rétention | Séance ≥ 80 % du crédit au moins 7 jours après la première |
| Confiance | Comme v1, réduite d'un cran en cas de contestation |
| Plafond | « Compréhension partielle » tant qu'aucune preuve d'application n'existe |

## Modèle `chapter-mastery-v1` (historique)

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

- Persistance : SQLite depuis ADR-0008 (2026-11-30), avec un cache dans le navigateur (`engineer-learning-os:chapter-mastery:v1`). Toujours absent de l'export JSON du cursus.
- La grille des questions ouvertes repose sur des mots clés : une explication juste formulée avec des synonymes peut être sous-notée. C'est la raison d'être de la contestation, et pourquoi ce score reste une estimation.
- Aucun exercice d'application (calcul, cas, code) : « Application autonome » reste inaccessible.
- La qualité des questions dépend des notions saisies et des documents rattachés.

## Rollback

Module, composition et route sont additifs. Le schéma v3 du cursus reste lisible : les notions sont simplement ignorées si l'UI est retirée.
