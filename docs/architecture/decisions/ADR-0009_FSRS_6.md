# ADR-0009 — FSRS-6 pour les flashcards du Studio

- Statut : `ACCEPTED`
- Date : 2026-11-30
- Ticket : T-ELOS-004
- Source : MASTER PROMPT §20 ; ADR-0004 (préférer `ts-fsrs`, MIT, au code AGPL du plugin LearnHarness)

## Contexte

Le Studio propose deux planificateurs pour ses flashcards : l'échelle de Leitner (par défaut) et FSRS-4.5, implémenté à la main avec ses 17 paramètres publiés. Le MASTER PROMPT demande d'évaluer FSRS-6 ou une implémentation maintenue équivalente. Il demande aussi de tester dates, fuseaux et changements d'heure, et de ne jamais réinitialiser l'historique de révision.

## Décision

- Ajouter **FSRS-6** à côté de Leitner et de FSRS-4.5, via **`ts-fsrs` 6.0.1** (MIT, organisation open-spaced-repetition, 21 paramètres par défaut). Sa seule dépendance, `@open-spaced-repetition/srs-kit`, est sous BSD-3-Clause, compatible avec l'AGPL.
- **Déterministe** : pas d'aléa sur les intervalles (`enable_fuzz: false`) ni d'étapes d'apprentissage dans la journée (`enable_short_term: false`), rétention cible 0,9.
- **Correspondance des notes** : échec → Again, partiel → Hard, réussite → Good. FSRS-4.5 ne distinguait que réussite et échec ; FSRS-6 exploite la note « partiel » déjà enregistrée.
- **Aucun état supplémentaire** : comme pour FSRS-4.5, la mémoire d'une carte est recalculée depuis son propre historique, en ignorant les répétitions à moins de 12 h. Changer de planificateur ne réinitialise ni ne perd rien.
- **Pas de changement silencieux** : Leitner reste le défaut, FSRS-6 est proposé comme expérimental.
- **Évaluation par rejeu** : FSRS-6 est ajouté au tableau de comparaison du Studio (log-loss, Brier sur l'historique de l'apprenant), à l'outil MCP `elos_compare_schedulers` et au script `scripts/evaluate-schedulers.ts`, qui transmettent maintenant la note « difficile » des journaux Anki.

## Ce qui n'est pas affirmé

FSRS-6 n'a **pas** été mesuré sur les historiques Anki publics. Seul FSRS-4.5 l'a été. L'interface le dit. La mesure se lance avec `scripts/evaluate-schedulers.ts` sur les fichiers du jeu de données open-spaced-repetition, à télécharger : ils ne sont pas versionnés.

## Vérification

`tests/unit/scientific-pedagogy/fsrs6.test.ts` :
- 21 paramètres ;
- correspondance des notes ;
- intervalles de référence épinglés (une mise à jour de la bibliothèque qui modifie la planification sera détectée) ;
- ordre Again < Hard < Good ;
- répétitions de même séance ignorées et ordre d'entrée indifférent ;
- décroissance du rappel ;
- **intervalles identiques sous les fuseaux UTC, Europe/Paris, Pacific/Kiritimati, America/Los_Angeles et Asia/Kolkata** (processus séparés) ;
- jours calendaires exacts aux changements d'heure européens d'automne et de printemps ;
- historique conservé au changement de planificateur ;
- lecture de l'état sauvegardé ;
- présence de FSRS-6 dans le rejeu.

## Rollback

Revenir à « Leitner » ou « FSRS-4.5 » dans le Studio : l'historique est intact. Retirer FSRS-6 du code revient à supprimer `fsrs6.ts`, la dépendance et l'option ; un état sauvegardé sur `FSRS_6` est relu comme Leitner.
