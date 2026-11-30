# Métriques produit

## Principe

Mesurer l'**efficacité pédagogique**, pas le temps d'écran. Ne jamais maximiser artificiellement le temps passé (addendum §19). Les données restent sur l'appareil (ADR-0002) : aucune analytique externe.

## Métriques et disponibilité (2026-11-30)

| Métrique | Calculable aujourd'hui ? | Source possible |
|---|---|---|
| Compréhension de la proposition de valeur | Non — test utilisateur (S1) | Protocole |
| Complétion de l'onboarding | Non — pas d'onboarding par étapes | À instrumenter |
| Temps jusqu'au premier bénéfice | Non | Horodatages locaux : création de la première matière → première réponse |
| Réussite de l'import PDF | Partiel | Résultat d'import dans le Studio (local) |
| Première séance terminée | Oui, localement | `chapter-mastery` : séances `COMPLETED` |
| Retour à J+1 / J+7 | Oui, localement, pour l'apprenant seul | Dates des preuves |
| Exercices et révisions réalisés | Oui, localement | Preuves de chapitre, journal de révision du Studio |
| Progression pédagogique mesurée | Oui | `chapter-mastery-v2` (estimation, avec limites) |
| Satisfaction | Non | Question en fin de test |
| Abandon par étape | Non | À instrumenter |

## Instrumentation proposée `HYPOTHÈSE`

Un journal d'usage **local** (événements horodatés sans contenu de cours), consultable et exportable par l'apprenant, désactivable. Aucune remontée sans consentement explicite et sans décision du propriétaire.
