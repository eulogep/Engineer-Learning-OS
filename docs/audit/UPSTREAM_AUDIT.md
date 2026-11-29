# Audit upstream — LearnHarness

- Dépôt : https://github.com/amosblomqvist/learnharness
- Version : `0.7.0` (dernier tag ; tags précédents : v0.6.1, v0.6.0, v0.5.0, v0.4.1)
- Commit de référence : `2112f61f1a1ec1a260e1074718adb78918ea0637` — 2026-11-29 — *fix(plan): lay out node ids that collide with Object.prototype (#845)*
- Historique : 1 326 commits
- Méthode : clone public en lecture seule dans un répertoire temporaire, hors de ce dépôt. Aucun fichier copié ici. Aucune donnée privée envoyée.
- Fichiers lus : `AGENTS.md`, `LICENSE`, `SECURITY.md`, `package.json`, `proxy.ts`, `docs/architecture.md`, `docs/teaching-methodology.md`, `docs/plugin-architecture.md` (début), `plugins/flashcards/{README.md, LICENSE, FSRS-LICENSE.txt}`, arborescence de `src/`, `lib/`, `plugins/`, `examples/plugins/`, `tests/`.
- **Non lus** (à compléter avant toute réutilisation détaillée) : `docs/development.md`, `docs/plugin-examples.md`, le code de `src/agent/`, `src/store/`, `components/`, `electron/`, ainsi que les 450 fichiers de `tests/`.
- **Tests upstream non exécutés** : les exécuter imposerait d'installer ses dépendances (dont Electron et puppeteer-core). Comme la stratégie retenue (ADR-0004) n'intègre pas son code, cette installation n'apporte pas de preuve utile à ce stade.

## Architecture observée

| Zone | Rôle |
|---|---|
| `app/` | Pages et transport HTTP Next.js (`api/chat`, `api/chats/:id/stream`) |
| `components/` | État navigateur et présentation (`session-core.ts`, `graph-view.tsx`) |
| `src/server/` | Composition, admission, liveness, jobs |
| `src/agent/` | Construction des agents (Prober, Teacher, Practitioner), outils, flux fournisseurs, sous-agents |
| `src/core/` | Contrats, projections, algorithmes (graphe, citations, compaction, coûts) |
| `src/store/` | Adaptateurs fichiers (chats, jobs, graphe, réglages, identifiants) |
| `electron/` | Hôte desktop, gardes de navigation, transport des identifiants |
| `plugins/` | Plugins cœur : flashcards (FSRS-6), coding-questions, drawing-pad, rich-code-blocks, ui-showcase |

Pile : Next.js 16.4, React 19.2, Electron, `@earendil-works/pi-ai` et `pi-agent-core` 1.5.2 (moteur d'agents et fournisseurs), `@xyflow/react` (graphe), KaTeX/Temml, pdfjs-dist, MCP SDK, `jose`.

## Flux principaux

- **Session et tour** : `POST /api/chat` valide et enregistre l'entrée **avant** l'inférence. Un agent Pi est reconstruit à partir de l'historique sauvegardé. Le flux SSE `GET /api/chats/:id/stream` rejoue les événements puis diffuse en direct. Un tour concurrent reçoit une 409.
- **Diagnostic → plan → enseignement** : le *Prober* (`probe`, `recall`, `probe_done`) délimite les connaissances actuelles et l'objectif. Le *Teacher* produit un plan sous forme de DAG Mermaid validé (`plan_init`), puis enseigne par `explain` et `quiz`. La méthodologie impose une vérification après chaque étape de raisonnement.
- **Pratique** : `problem` fixe l'énoncé **et** la solution avant la réponse ; `conclude` enregistre le résultat et révèle la solution. Ces résultats sont des preuves de session, pas de la maîtrise du graphe.
- **Graphe** : extraction a posteriori de propositions et de chaînes de raisonnement → auditeur d'identité → fusion déterministe → registres JSONL. Le graphe représente des propositions objectives, **pas** des niveaux de compréhension.
- **Persistance** : fichiers JSON/JSONL synchrones, avec renommage temporaire pour certaines écritures, sans transaction multi-fichiers. Un seul serveur par profil de données.
- **Plugins** : API v1 de confiance, désactivés par défaut, backend exécuté dans le processus Node du serveur, sans sandbox (la documentation l'assume explicitement).
- **Fournisseurs** : emplacements Strong, Cheap et Vision ; aucun modèle imposé par défaut ; refus plutôt que basculement silencieux ; clés stockées dans un `auth.json` séparé.

## Sécurité observée

- `proxy.ts` (convention Next 16, ex-middleware) protège toutes les routes `/api` par une capacité desktop.
- Garde de chemins sensibles (`.env`, fichiers d'authentification, emplacements privés du dossier personnel) : défense en profondeur par chemin, **pas** une sandbox.
- Les outils de lecture de fichiers ont pour racine par défaut le dossier personnel de l'utilisateur serveur.
- Politique de divulgation privée (`SECURITY.md`).
- **Inadapté tel quel à Internet ou au multi-utilisateur** : pas d'authentification web, ni d'isolation entre utilisateurs, ni de sandbox pour les plugins. C'est cohérent avec l'avertissement du MASTER PROMPT §28.

## Points notables pour ELOS

- `AGENTS.md` upstream impose « no guessing » (demander avant toute décision). Cette règle est spécifique à l'upstream et ne s'applique pas ici.
- Le FSRS-6 du plugin flashcards est adapté de `ts-fsrs@5.2.3` (MIT) : ELOS peut utiliser `ts-fsrs` directement.
- La théorie pédagogique (`docs/teaching-methodology.md`) est une source d'idées réutilisable sous forme de pattern : états de connaissance, arbre minimal, une étape et une vérification à la fois, fondations inconditionnellement vraies.
