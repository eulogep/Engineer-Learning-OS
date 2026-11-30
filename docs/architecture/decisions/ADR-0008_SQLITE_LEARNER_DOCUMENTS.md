# ADR-0008 — Cursus et entraînement persistés dans SQLite

- Statut : `ACCEPTED`
- Date : 2026-11-30
- Ticket : T-ELOS-003 (migration explicitement autorisée par le propriétaire le 2026-11-30)
- Source : ADR-0001 (« SQLite est l'autorité sur tentatives, preuves, évaluations, compétences et révisions »), ADR-0002, ADR-0005, ADR-0006 ; MASTER PROMPT §8, §33, §35

## Contexte

Le cursus (`academic-management`) et l'entraînement par chapitre (`chapter-mastery`) n'existaient que dans le `localStorage` du navigateur : ils étaient perdus si le navigateur était vidé, et invisibles d'un navigateur à l'autre. ADR-0001 fait de SQLite l'autorité.

Le projet n'utilise pas Prisma Migrate : la base locale est créée par un script SQL idempotent (`npm run db:setup:local`). Il n'existait aucun suivi de version du schéma.

## Décision

### Schéma et migrations

- **Migrations SQL versionnées** dans `prisma/migrations-sql/NNNN_nom.sql`. Le script `setup-local-db.mjs` les applique dans l'ordre, chacune dans une transaction, et les enregistre dans `_elos_schema_migrations`. `0001_baseline` reprend à l'identique les tables existantes (idempotente) ; `0002_learner_documents` est additive.
- **Sauvegarde avant migration** de toute base existante : `sqlite3 .backup`, puis `PRAGMA integrity_check`. Si la vérification échoue, rien n'est migré.
- Le schéma Prisma reflète exactement ces tables. Un test d'intégration le vérifie avec `prisma migrate diff`, dont la seule différence attendue est la table de suivi.
- Prisma Migrate est écarté : il imposerait de « rebaseliner » chaque base existante, sans apporter davantage que ce mécanisme dans un contexte local mono-utilisateur.

### Modèle de stockage

- `LearnerDocument (learnerId, key, schemaVersion, revision, payload, createdAt, updatedAt)` : un **agrégat validé** par document (`academic-workspace`, `chapter-mastery`), en JSON, avec une révision gérée par le serveur. `learnerId = "local"` (ADR-0002).
- `LearnerDocumentRevision` : historique des écritures acceptées, ajout seul, élagué aux **50 dernières révisions** (récupération, MASTER PROMPT §35).
- On stocke l'agrégat plutôt que des tables normalisées (années, matières, notes, séances…) parce que les domaines sont conçus comme des agrégats immuables, sauvegardés entiers et validés en bloc, avec contrôle de révision. Une projection normalisée pourra être ajoutée quand une requête côté serveur en aura besoin (statistiques, planning), sans changer l'autorité.

### API

- `GET/PUT /api/learner-store/[key]`. `PUT { expectedRevision, document }` : 409 avec la version courante si `expectedRevision` est périmée ; 422 si le document est invalide ; 413 au-delà de 5 Mo ; 503 si la base est absente, avec une indication si les tables manquent.
- **Validation serveur identique à celle du navigateur** : `parseStoredWorkspace` et `parseStoredStore` migrent les anciennes versions puis valident. Le serveur conserve la version normalisée au schéma courant.
- Cas d'usage indépendants du framework (`src/main/learner-documents.ts`), adaptateur Prisma transactionnel (`src/main/prisma-learner-store.ts`). Une première écriture concurrente est détectée par la clé primaire et renvoyée comme conflit.

### Navigateur

- `localStorage` devient un **cache**. Un pont invisible (`LearnerStoreSync`) synchronise au chargement, après chaque enregistrement local (délai de 300 ms), au retour de la connexion et quand l'onglet redevient visible.
- La décision est une fonction pure, `planSync(meta, cache, serveur)` :

| Situation | Action |
|---|---|
| Base indisponible | Mode navigateur seul ; modifications marquées en attente |
| Base vide, cache présent | Envoi : la première révision de la base reprend les données du navigateur |
| Cache absent ou à jour, base plus récente | Récupération |
| Modifications en attente, base inchangée depuis la dernière synchro | Envoi |
| Modifications en attente, base modifiée entre-temps ; ou navigateur jamais synchronisé dont les données diffèrent de la base | **La base gagne** ; la copie locale est conservée sous une clé datée et téléchargeable |

- Rien n'est remplacé si le cache a changé pendant l'échange ; la synchronisation est relancée.
- Une ligne d'état sous le titre du cursus et de la séance indique où les données sont enregistrées.
- Après la mise de côté de données locales corrompues, l'état de synchronisation est oublié pour que la version de la base revienne, au lieu d'écraser la base avec un cursus vide.

## Conséquences

- Les données survivent à un nettoyage du navigateur et se retrouvent dans un autre navigateur de la même machine.
- Sur Vercel (sans base), l'API répond 503 et l'application fonctionne comme avant, en navigateur seul.
- Un navigateur neuf qui crée des données avant la fin de sa première synchronisation peut voir la version de la base l'emporter. Sa copie est conservée et signalée.

## Vérification

- Unitaires : `planSync`, contrat du dépôt, cas d'usage (validation, 409, 422, normalisation), client de synchronisation de bout en bout contre un serveur en mémoire (import initial, nouveau navigateur, hors ligne puis reprise, conflit avec copie conservée, document refusé).
- Intégration SQLite (`tests/integration/learner-store-sqlite.test.mjs`) : migration d'une base de l'ancien format avec sauvegarde intègre et données préservées ; absence d'écart entre le SQL et Prisma ; révisions, conflits, élagage à 50 et premières écritures concurrentes.
- Navigateur (`tests/integration/learner-store-browser.test.mjs`) : une modification arrive dans SQLite et revient dans un navigateur vierge ; sans base, mode navigateur seul sans erreur.

## Rollback

Restaurer la sauvegarde `prisma/backups/…-before-0002.db` (procédure dans `docs/development/V1_LOCAL_RUNBOOK.md`). Le code précédent ignore les nouvelles tables. Supprimer les tables est une opération destructive et manuelle, jamais automatique.
