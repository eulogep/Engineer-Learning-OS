# ADR-0010 — Content Security Policy complète, sans nonce

- Statut : `ACCEPTED`
- Date : 2026-11-30
- Ticket : suite de T-ELOS-005 (S2 de l'analyse des écarts de sécurité)
- Source : MASTER PROMPT §28–29 ; ADR-0007 ; guide CSP de Next 16 (`node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md`)

## Contexte

ADR-0007 a posé une CSP partielle (`frame-ancestors`, `base-uri`, `object-src`, `form-action`). Il restait à couvrir les scripts, styles, connexions, workers et médias. Ce que l'application utilise réellement :

- les scripts en ligne de l'App Router ;
- les workers pdf.js et Tesseract (`/vendor`) ;
- le worker Whisper (`/_next/static/media/`) avec WebAssembly ONNX ;
- les URL `blob:` (audio enregistré, téléchargements) ;
- le Hub Hugging Face, pour télécharger le modèle Whisper quand l'apprenant lance une transcription locale ;
- Supabase, seulement si la synchronisation distante est configurée.

## Décision

**Politique sans nonce** (option « Without Nonces » du guide Next 16), calculée dans `next.config.ts` (`buildContentSecurityPolicy`) :

| Directive | Valeur |
|---|---|
| `default-src` | `'self'` |
| `script-src` | `'self' 'unsafe-inline' 'wasm-unsafe-eval'` (+ `'unsafe-eval'` en `next dev` seulement) |
| `style-src` | `'self' 'unsafe-inline'` |
| `img-src` / `media-src` / `font-src` | `'self'` + `data:`/`blob:` là où l'application en crée |
| `connect-src` | `'self'`, `https://huggingface.co`, `https://*.huggingface.co`, `https://*.hf.co`, origine Supabase si `NEXT_PUBLIC_SUPABASE_URL` |
| `worker-src` | `'self' blob:` |
| `object-src` / `frame-ancestors` | `'none'` |
| `base-uri` / `form-action` / `manifest-src` | `'self'` |
| `upgrade-insecure-requests` | seulement en HTTPS (Vercel) : en local, `http://127.0.0.1` doit continuer de fonctionner |

**Workers empaquetés** : un worker applique la CSP de **sa propre réponse**, alors qu'un script classique chargé par une page l'ignore. `/_next/static/*` reçoit donc la même politique avec `'unsafe-eval'` en plus. Le runtime ONNX (Emscripten embind) contient un `new Function` dont l'appel pendant une transcription ne peut pas être exclu. Les deux règles d'en-têtes sont disjointes, si bien qu'une réponse ne porte jamais deux CSP. Les pages, elles, n'autorisent jamais `eval`.

**Zod en mode `jitless`** (`src/shared/zod-config.ts`, importé en premier par la coquille) : Zod 4 sondait `Function("")` pour activer un chemin JIT, ce que la CSP signalait comme violation. Le résultat de la validation est identique.

## Pourquoi pas des nonces

Des nonces imposent le rendu dynamique de chaque page. Les pages, aujourd'hui statiques, perdraient leur rapidité et leur mise en cache hors ligne par la PWA. Le gain se limiterait aux scripts **en ligne** injectés. Or React échappe les contenus, et la principale défense ajoutée ici est ailleurs : `connect-src` empêche un script, même injecté, d'**envoyer des données à un hôte tiers**, et aucun script tiers ne peut être chargé. Les nonces ou l'intégrité des sous-ressources (SRI) restent possibles plus tard.

## Conséquences

- Ajouter un service externe (police, analytics, API) exige de modifier explicitement `connect-src` ou la directive concernée. Cette friction est voulue (MASTER PROMPT §29).
- Si un domaine personnalisé sert le modèle Whisper, ou si Hugging Face change de CDN, `connect-src` est à ajuster.

## Vérification

- `tests/unit/security/csp.test.ts` : directives, `eval` interdit en production, liste `connect-src`, Supabase optionnel, `upgrade-insecure-requests` en HTTPS seulement, politique des workers.
- `tests/integration/csp-browser.test.mjs` (Chrome, build de production) :
  - aucune violation sur 17 routes, Studio et séance compris ;
  - WebAssembly, worker local et worker `blob:` fonctionnent ;
  - `eval` est bloqué, ainsi qu'un `fetch` vers un hôte tiers, et ce sont les seules violations relevées ;
  - une seule CSP par réponse, avec `'unsafe-eval'` uniquement sur `/_next/static`.
- Tests de sécurité HTTP, de routes et de synchronisation : aucune régression.

**Non vérifié** : une transcription Whisper réelle sous CSP. Elle demande de télécharger le modèle depuis Hugging Face. La politique du worker est conçue pour qu'elle fonctionne même si ONNX utilise `eval`.

## Rollback

Revenir à la politique d'ADR-0007 dans `next.config.ts` et retirer l'import de `zod-config`.
