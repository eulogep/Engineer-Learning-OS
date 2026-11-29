# ADR-0004 — Licence AGPL et stratégie d'intégration de LearnHarness

- Statut : `ACCEPTED` (révision 2 du 2026-11-29 ; la révision 1 proposait de rester propriétaire)
- Date : 2026-11-29
- Décideur : titulaire des droits (Euloge Mabiala), qui a choisi le passage en AGPL
- Source : MASTER PROMPT — EULOGE LEARNING OS, §2, §4, §5
- Référence upstream : `amosblomqvist/learnharness` v0.7.0, commit `2112f61f1a1ec1a260e1074718adb78918ea0637` (2026-11-29)

## Contexte

L'audit ([UPSTREAM_AUDIT](../../audit/UPSTREAM_AUDIT.md), [LICENSE_AUDIT](../../audit/LICENSE_AUDIT.md)) établit que :

1. LearnHarness est sous licence `AGPL-3.0-only`.
2. Engineer Learning OS était sous licence propriétaire depuis la v0.3.0. Copier du code AGPL aurait imposé un changement de licence.
3. LearnHarness est une application **desktop mono-utilisateur** : fichiers JSON sans transaction, plugins de confiance sans sandbox, outils de lecture enracinés dans le dossier personnel. Sa documentation précise que ses gardes Electron ne constituent pas une authentification web.
4. ELOS dispose déjà d'un monolithe modulaire fonctionnel (ADR-0001), d'environ 30 modules métier et de 742 tests.

## Décision 1 — Licence

Engineer Learning OS passe sous **`AGPL-3.0-only`**. C'est la même variante que l'upstream, ce qui permet de reprendre son code sans conflit. La mise en œuvre est décrite dans [docs/legal/AGPL_COMPLIANCE.md](../../legal/AGPL_COMPLIANCE.md).

## Décision 2 — Stratégie d'intégration

| | A. Fork complet | B. Extension par plugins LearnHarness | C+. Application ELOS + reprise ciblée de code LearnHarness |
|---|---|---|---|
| Licence | Compatible | Compatible | Compatible |
| Existant ELOS | Portage ou abandon de 30 modules, des preuves canoniques et de la synchro | Deux applications à faire cohabiter | Préservé |
| Sécurité web | Modèle desktop à reconstruire | Plugins = code non isolé | Frontières ADR-0002 conservées |
| Stockage | Fichiers JSON sans transaction | Idem | SQLite / IndexedDB existants |
| Gain pédagogique | Immédiat | Élevé | Progressif, mais on peut reprendre le code le plus utile |
| Réversibilité | Faible | Moyenne | Élevée |

**Retenu : C+.** ELOS reste l'application hôte. Les modules LearnHarness utiles peuvent maintenant être **repris en code**, et plus seulement en idées, aux conditions suivantes :

- un module repris est isolé derrière un port ELOS (`src/modules/…`) et ne contourne pas les frontières d'ADR-0001 ;
- en-têtes de copyright et de licence conservés, mention de modification ajoutée, commit d'origine consigné dans `THIRD_PARTY_NOTICES.md` ;
- aucun outil d'accès au système de fichiers ou au terminal de LearnHarness n'est exposé à distance (MASTER PROMPT §28) ;
- les plugins communautaires restent désactivés tant qu'aucune sandbox n'existe.

Candidats à évaluer en priorité, dans l'ordre :

1. la validation du plan pédagogique en DAG et la boucle *probe → plan → étape → vérification* ;
2. l'engagement de la solution avant la réponse en pratique (`problem` / `conclude`) ;
3. la fusion déterministe des propositions du graphe ;
4. FSRS-6 : préférer `ts-fsrs` (MIT, bibliothèque d'origine) au sous-ensemble du plugin flashcards.

**Pourquoi pas A** : un fork remplacerait une base testée par une base desktop qu'il faudrait sécuriser pour le web, et ferait perdre les données et le modèle de preuves existants. Il reste possible plus tard si le cœur ELOS converge vers LearnHarness.

## Conséquences

- Le code source doit être offert à tout utilisateur qui interagit à distance avec une version modifiée. Un lien « Code source » est présent sur toutes les pages, et le dépôt est public.
- Les dépendances sous licence non libre sont proscrites : `@mdxeditor/editor`, inutilisé, a été retiré parce qu'il tirait `@codesandbox/nodebox` (Sustainable Use License).
- Les données personnelles et les documents universitaires ne sont jamais publiés au titre de la conformité.

## Rollback

Revenir à une licence propriétaire n'est possible que pour du code dont le titulaire détient tous les droits, et seulement si aucun code AGPL tiers n'a été incorporé. Les copies déjà distribuées sous AGPL le restent.
