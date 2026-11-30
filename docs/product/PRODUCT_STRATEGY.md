# Stratégie produit

## Principe

Un étudiant ne cherche pas un RAG, des agents ou FSRS-6. Il veut **comprendre ses cours, réussir ses exercices, retenir et préparer ses examens avec plus de confiance**. Complexité technique en arrière-plan, simplicité au premier plan. `DÉCISION`

## Cible

- Principal : étudiant avec plusieurs matières, des documents dispersés, peu de temps et des examens à préparer. `HYPOTHÈSE` (voir [PERSONAS](PERSONAS.md))
- Usage réel aujourd'hui : un seul apprenant, local (ADR-0002). `OBSERVATION`

## Ce que le produit fait réellement (2026-11-30)

Organiser ses matières et chapitres ; importer ses cours (PDF, Markdown, texte, OCR local) ; poser une question à ses cours avec citation de la page ; s'entraîner sur un chapitre (QCM et questions ouvertes tirées de ses documents, indices, correction sourcée) ; voir une estimation honnête de sa maîtrise ; réviser des flashcards au bon moment ; sauvegarder sur son ordinateur. `OBSERVATION` — détail et preuves dans [FEATURE_BENEFIT_MATRIX](FEATURE_BENEFIT_MATRIX.md).

## Règles de priorisation

1. **Impact utilisateur d'abord** : bug visible > blocage de parcours > compréhension > confort.
2. **Anti-sur-ingénierie** (addendum §21) : avant tout nouvel agent, algorithme ou service, répondre par écrit à : quel problème ? observé ou supposé ? une règle déterministe, une meilleure interface ou une meilleure formulation suffisent-elles ? peut-on réutiliser l'existant ? quel coût de maintenance ? Exemple appliqué : le bloc d'accueil « Aujourd'hui » est une règle déterministe (`src/main/today-plan.ts`), pas une IA.
3. **Aucune fausse fonctionnalité** : pas d'entrée de menu « Planning » tant qu'aucun planificateur n'existe. `DÉCISION`
4. **Une action principale par écran.**
5. **Mesurer avant d'affirmer** : aucune promesse publique sans preuve (voir [VALUE_PROPOSITION](VALUE_PROPOSITION.md)).

## Hors périmètre sans validation du propriétaire

Déploiement public, page marketing publiée, paiement, collecte de données d'usage, nom commercial (« Euloge » ou « Engineer » Learning OS, R3).
