# Onboarding progressif

## Existant (2026-11-30) `DÉCISION`

Accueil vide → « Commence en trois étapes » : ajouter une matière, importer un cours, s'entraîner. Aucune question préalable, aucune fonctionnalité avancée affichée.

## Cible (addendum §9) `HYPOTHÈSE`

| Étape | Question | Utilisation | Facultative |
|---|---|---|---|
| 1 | Que veux-tu faire ? (comprendre un cours, préparer un examen, faire un TD/TP, mémoriser, apprendre une compétence) | Choisit la première activité proposée | Non |
| 2 | Quelle matière ? | Crée la matière (année et semestre créés automatiquement, modifiables ensuite) | Non |
| 3 | Combien de temps as-tu ? | Taille de la séance | Oui |
| 4 | Ajoute un support | Import + rattachement direct à la matière | Oui |
| 5 | Démarrer | Séance réelle sur ce support | Non |

Règles : ne demander que le nécessaire ; tout passer sauf l'essentiel ; tout modifiable ensuite ; ne jamais afficher de fonctionnalité non opérationnelle.

## Prérequis techniques identifiés

Création implicite de l'année et du semestre ; rattachement du document au moment de l'import (NEXT_STEPS 6) ; extraction automatique des notions clés depuis le document (aujourd'hui saisies à la main).

## Mesures de réussite

Taux de complétion par étape et temps jusqu'à la première séance : à instrumenter localement (voir [PRODUCT_METRICS](PRODUCT_METRICS.md)).
