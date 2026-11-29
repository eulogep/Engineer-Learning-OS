# Résultats de tests

| Date | Emplacement | Commande | Résultat |
|---|---|---|---|
| 2026-11-29 | iCloud (ancien) | `npm run test:ci` | 733/742 ; 9 échecs d'environnement (bug du point d'entrée MCP avec un chemin contenant des espaces, `zod` effacé par iCloud, lecture annulée d'un doublon `… 2.ts`) |
| 2026-11-29 | iCloud (ancien) | `tsc --noEmit` | Bloqué plus de 14 min en E/S sur des doublons iCloud |
| 2026-11-29 | `~/Developer/Engineer-Learning-OS` | `npx tsc --noEmit` | exit 0 (7 s) |
| 2026-11-29 | `~/Developer/Engineer-Learning-OS` | `npm run lint` | exit 0 |
| 2026-11-29 | `~/Developer/Engineer-Learning-OS` | `npm run test:ci` | **742/742** (dont 33 nouveaux tests `academic-management`), exit 0 |
