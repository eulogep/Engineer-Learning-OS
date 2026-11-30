# ADR-0007 — Garde des routes API et en-têtes de sécurité

- Statut : `ACCEPTED`
- Date : 2026-11-30
- Ticket : T-ELOS-005
- Source : MASTER PROMPT §28 et §37 (protections dès les premières phases) ; ADR-0002 (« origine valide » pour toute requête qui modifie un état)

## Contexte

Le serveur local expose six routes mutantes, dont `/api/notebooklm/execute` (exécution locale, désactivée par défaut) et `/api/correction` (appel possible au service externe Z.ai, désactivé par défaut pour les données réelles). Aucune ne vérifiait l'origine des requêtes. Deux attaques étaient donc possibles depuis une page web quelconque ouverte dans le même navigateur :

- **CSRF** : la page envoie un POST vers `http://127.0.0.1:3000/api/...` ;
- **DNS rebinding** : la page fait résoudre son propre domaine vers `127.0.0.1`. Ses requêtes deviennent alors « même origine » pour le navigateur, ce qui lui permet aussi de lire les réponses.

Aucun en-tête de sécurité n'était envoyé.

## Décision

1. **`src/proxy.ts`** (convention Next 16, qui remplace le middleware ; runtime Node.js) sur `/api/:path*`. La politique est une fonction pure, testée unitairement, dans `src/shared/security/request-guard.ts` :
   - **hôte autorisé** pour toute requête `/api` : `localhost`, `127.0.0.1`, `[::1]`, plus `ELOS_ALLOWED_HOSTS` et les hôtes fournis par Vercel (`VERCEL_URL`, `VERCEL_BRANCH_URL`, `VERCEL_PROJECT_PRODUCTION_URL`) ;
   - **méthodes mutantes** : refus si `Sec-Fetch-Site: cross-site`, ou si l'hôte de l'`Origin` diffère de l'en-tête `Host` (les origines `null` et `file:` sont refusées). On compare l'hôte et non le schéma, pour fonctionner derrière un proxy TLS ;
   - les requêtes sans `Origin` ni `Sec-Fetch-Site` (scripts locaux, tests) sont acceptées sur un hôte autorisé : elles ne peuvent pas provenir d'une page web, donc pas d'un CSRF ;
   - refus en **403** JSON (`code`, message), avec `Cache-Control: no-store`.
2. **En-têtes sur toutes les routes** (`next.config.ts`) : `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Cross-Origin-Opener-Policy: same-origin`, `Permissions-Policy` (caméra, géolocalisation, paiement et USB désactivés ; micro réservé à l'application) et une CSP limitée à `frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'`.

## Pourquoi pas une CSP complète maintenant

Une CSP couvrant les scripts exige des nonces par requête. Cela force le rendu dynamique de pages aujourd'hui statiques, et il faut aussi autoriser explicitement les workers pdf.js, le service worker et WebAssembly (ONNX/Whisper). C'est un chantier à part (S2 « reste à faire »), avec un test navigateur dédié. Les directives retenues ici ne peuvent pas casser le rendu : le balayage des routes dans Chrome passe sans erreur.

## Conséquences

- Accès depuis un autre appareil (téléphone sur le réseau local) : renseigner `ELOS_ALLOWED_HOSTS`, sinon l'API répond 403. ADR-0002 exclut toujours l'exposition réseau sans ticket de sécurité.
- Domaine personnalisé sur Vercel : l'ajouter à `ELOS_ALLOWED_HOSTS`.
- Les pages restent servies quel que soit l'hôte : elles ne contiennent aucune donnée privée, qui vit dans le navigateur, propre à chaque origine.

## Vérification

- `tests/unit/security/request-guard.test.ts` : politique (rebinding, CSRF, origines `null`/`file:`, proxy TLS, clients sans navigateur, configuration) et en-têtes.
- `tests/integration/security-http.test.mjs`, contre le build de production : en-têtes présents, 403 sur origine étrangère, 403 sur `Sec-Fetch-Site: cross-site`, 403 sur hôte étranger même en GET, requêtes de même origine et scripts acceptés.
- `tests/integration/v1-routes-browser.test.mjs` : aucune régression, y compris les appels API faits depuis la page.

## Rollback

Supprimer `src/proxy.ts` et la fonction `headers()` de `next.config.ts`. Aucune donnée n'est touchée.
