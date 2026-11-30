# ADR-0005 — Domaine « gestion universitaire » éditable

- Statut : `ACCEPTED`
- Date : 2026-11-29
- Source : MASTER PROMPT §8, §10, §16 ; ADR-0001, ADR-0002

## Contexte

`src/modules/current-semester/` décrit le semestre en cours sous forme de **registre statique** versionné dans le code. L'apprenant ne peut ni créer une matière, ni saisir un coefficient, une date d'examen ou une note. Le MASTER PROMPT (§10) demande un espace universitaire éditable, avec des coefficients et des règles configurables, et interdit d'inventer les règles de l'établissement.

## Décision

Créer `src/modules/academic-management/`, un module pur sans dépendance au framework :

- entités `AcademicYear`, `Semester`, `Subject`, `Chapter`, `ExamDate`, `Grade`, `GradingRules` ;
- fonctions de mutation immuables qui renvoient `MutationResult` (`ok` + workspace, ou erreurs de validation) ;
- identifiants et horloge injectés (`DomainContext`) pour des tests déterministes ;
- persistance locale (`localStorage`) avec numéro de révision et refus en cas de conflit entre onglets ;
- export et import JSON versionnés, avec validation champ par champ et contrôle d'intégrité référentielle.

La route `/academic` (« Cursus ») est la couche de présentation. Elle ne calcule aucune règle métier.

## Invariants

1. **Aucune règle inventée.** Sans barème ni mode de pondération, `subjectAverage` renvoie `NOT_COMPUTABLE / GRADING_RULES_NOT_CONFIGURED`. Un poids manquant en mode `EXPLICIT_WEIGHTS` bloque le calcul. Une matière notée sans coefficient bloque la moyenne du semestre.
2. **Coefficient inconnu = `null`**, jamais 1 par défaut.
3. **Notes officielles et estimées séparées.** La moyenne officielle n'utilise que `OFFICIAL`. L'agrégat « avec estimations » est affiché à part et indique les types de notes inclus.
4. **La progression par chapitre est déclarative** (`NOT_STARTED`, `SEEN_IN_CLASS`, `STUDIED`, `REVIEWED`). L'interface l'indique explicitement : ce n'est pas une mesure de maîtrise.
5. **Archiver n'efface rien.** Seule une note saisie par erreur peut être supprimée, après confirmation.
6. **Les données corrompues ne sont jamais écrasées.** Elles sont signalées ; la mise de côté conserve une copie datée avant toute réinitialisation.
7. **Les dates sont des jours calendaires** comparés à minuit UTC, ce qui évite les décalages au changement d'heure.

## Rattachement des documents (schéma v2, T-ELOS-001)

- `DocumentLink { subjectId, chapterId | null, documentId, documentTitle, linkedAt }` relie une matière, et éventuellement un de ses chapitres, à un document de la bibliothèque du Learning Studio.
- **Aucune copie** : seul l'identifiant opaque du document est stocké. `documentTitle` est un instantané pour l'affichage quand le document n'est plus disponible (supprimé, ou importé sur un autre appareil). Un test E2E vérifie que le texte du document n'apparaît pas dans le cursus.
- **Pas de dépendance entre modules** : `academic-management` ignore le Studio. La traduction (`toDocumentRef`), la résolution (disponible ou absent) et les suggestions vivent dans la racine de composition `src/main/academic-documents.ts`.
- **Suggestions, jamais d'application automatique** : un document est proposé seulement si son libellé de matière dans le Studio est égal (sans accents ni casse) au titre ou au code de la matière. Une simple inclusion produirait des faux positifs (« SQL » ⊂ « NoSQL »).
- Le même document peut être rattaché à plusieurs matières, mais une seule fois par matière. Retirer un rattachement ne touche jamais au document. Archiver une matière conserve ses rattachements.
- Migration : les données v1 (navigateur et exports) reçoivent `documentLinks: []` au chargement. Les versions inconnues restent refusées. L'intégrité vérifie que le chapitre d'un lien appartient bien à sa matière.
- Le Studio accepte `/studio?doc=<id>` pour ouvrir un document précis.

## Modèle de priorités `priority-v1`

Heuristique déterministe et explicable. Chaque point est justifié par une raison affichée :

| Signal | Points | Condition |
|---|---|---|
| `EXAM_SOON` | 10 + 40 × (1 − jours / horizon) | Prochain examen dans l'horizon (30 jours par défaut) |
| `AT_RISK_AVERAGE` | 30 | Seuil renseigné par l'apprenant **et** moyenne (officielle + estimée) calculable et inférieure au seuil |
| `UNREVIEWED_CHAPTERS` | 20 × part des chapitres non révisés | Au moins un chapitre |
| `HIGH_COEFFICIENT` | 10 × coefficient / coefficient maximal | Au moins deux coefficients connus dans le semestre |

En cas d'égalité : examen le plus proche, puis ordre alphabétique. Ces poids sont un point de départ non calibré. Toute modification incrémente la version.

## Limites connues

- Stockage limité au navigateur courant : pas encore de persistance SQLite ni de synchronisation. Une migration additive Prisma est prévue (voir `project-memory/NEXT_STEPS.md`).
- Pas encore de lien avec les preuves (`learning-records`). Les rattachements aux documents ne valent que sur l'appareil qui détient la bibliothèque du Studio (IndexedDB).
- Le calcul suppose un barème unique pour toutes les matières.

## Rollback

Le module et la route sont additifs. Les retirer n'affecte aucune donnée existante. La clé `engineer-learning-os:academic-management:v1` reste dans le navigateur jusqu'à suppression manuelle.
