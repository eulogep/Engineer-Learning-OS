# Résultats de tests

| Date | Emplacement | Commande | Résultat |
|---|---|---|---|
| 2026-11-29 | iCloud (ancien) | `npm run test:ci` | 733/742 ; 9 échecs d'environnement (bug du point d'entrée MCP avec un chemin contenant des espaces, `zod` effacé par iCloud, lecture annulée d'un doublon `… 2.ts`) |
| 2026-11-29 | iCloud (ancien) | `tsc --noEmit` | Bloqué plus de 14 min en E/S sur des doublons iCloud |
| 2026-11-29 | `~/Developer/Engineer-Learning-OS` | `npx tsc --noEmit` | exit 0 (7 s) |
| 2026-11-29 | `~/Developer/Engineer-Learning-OS` | `npm run lint` | exit 0 |
| 2026-11-29 | `~/Developer/Engineer-Learning-OS` | `npm run test:ci` | **742/742** (dont 33 nouveaux tests `academic-management`), exit 0 |
| 2026-11-29 | `feat/academic-documents` | `npm run test:ci` | **755/755** (13 nouveaux) |
| 2026-11-29 | `feat/academic-documents` | `node --test tests/integration/v1-routes-browser.test.mjs` (serveur de production sur 127.0.0.1:3100, Chrome headless) | 2/2 : routes, dont `/academic` (accessibilité, aucune requête externe), et scénario E2E cursus ↔ Studio |
| 2026-11-29 | `feat/academic-documents` | typecheck, lint, build | exit 0 |
| 2026-11-29 | `feat/chapter-practice-evidence` | `npm run test:ci` | **782/782** (27 nouveaux) |
| 2026-11-29 | `feat/chapter-practice-evidence` | `node --test tests/integration/v1-routes-browser.test.mjs` | 3/3 (balayage des routes avec `/academic/practice`, scénario documents, scénario entraînement) |
| 2026-11-29 | `feat/chapter-practice-evidence` | typecheck, lint, build | exit 0 |
| 2026-11-30 | `feat/open-recall-hints` | `npm run test:ci` | **791/791** |
| 2026-11-30 | `feat/open-recall-hints` | `node --test tests/integration/v1-routes-browser.test.mjs` | 3/3 |
| 2026-11-30 | `feat/open-recall-hints` | typecheck, lint, build | exit 0 |
| 2026-11-30 | `feat/sqlite-persistence` | `npm run test:ci` | **811/811** |
| 2026-11-30 | `feat/sqlite-persistence` | `learner-store-sqlite.test.mjs`, `learner-store-browser.test.mjs`, `local-db-bootstrap.test.mjs` | 3/3, 2/2, 1/1 |
| 2026-11-30 | `feat/sqlite-persistence` | `v1-routes-browser.test.mjs` contre un serveur sans base, puis avec base partagée | 3/3 et 3/3 |
| 2026-11-30 | `feat/csp-full` | `npm run test:ci` | **838/838** |
| 2026-11-30 | `feat/csp-full` | `csp-browser`, `security-http`, `v1-routes-browser`, `learner-store-browser` | 1/1, 6/6, 3/3, 2/2 |
| 2026-11-30 | `feat/carnet-etoile` | `npm run test:ci` | **848/848** (3 nouveaux : `knowledge-map`) |
| 2026-11-30 | `feat/carnet-etoile` | `v1-routes-browser`, `csp-browser`, `security-http`, `learner-store-browser` (serveur sur base jetable) | 12/12 ; 10/12 sur une base déjà utilisée par un passage précédent (données E2E résiduelles) : ces tests exigent une base fraîche |
| 2026-11-30 | `feat/carnet-etoile` | typecheck, lint, build ; captures avant/après 1440 et 390 px | exit 0 ; aucun débordement horizontal |
