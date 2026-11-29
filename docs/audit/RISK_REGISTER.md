# Registre des risques

| ID | Risque | Probabilité | Impact | Mitigation | Propriétaire |
|---|---|---|---|---|---|
| R1 | Code AGPL repris sans attribution ni mention de modification | Moyenne | Moyen (non-conformité) | Produit passé en AGPL (ADR-0004 rév. 2) ; règles dans `docs/legal/AGPL_COMPLIANCE.md` ; registre dans `THIRD_PARTY_NOTICES.md` | Revue de PR |
| R2 | Périmètre du MASTER PROMPT (44 sections, 12 agents, 11 écrans) bien au-delà d'une session : risque de modules à moitié faits | Élevée | Élevé | §37 : un parcours vertical à la fois ; statut honnête (`PARTIAL`) dans `project-memory/` | Implémentation |
| R3 | Le nom « Euloge Learning OS » du MASTER PROMPT diverge du nom actuel « Engineer Learning OS » | Certaine | Faible | L'acronyme ELOS est commun aux deux. Renommage = décision produit du propriétaire, non appliquée | Propriétaire |
| R4 | Le dépôt dans iCloud Drive rend les E/S lentes (vérification de types et `grep` > 2 min) et crée des doublons « 2 » | Élevée | Moyen (CI locale lente, conflits) | **Réalisé le 2026-11-29 : dépôt déplacé dans `~/Developer`** | — |
| R5 | Documents académiques versionnés par erreur | Faible après S1 | Élevé | `.gitignore` corrigé ; secret et path scanner au backlog | Implémentation |
| R6 | Le cursus en `localStorage` est perdu si l'utilisateur vide le navigateur | Moyenne | Moyen | Export JSON disponible ; persistance SQLite au backlog | Implémentation |
| R7 | Des heuristiques de priorité non calibrées passent pour des vérités | Moyenne | Moyen | Raisons affichées, version `priority-v1`, documentation ADR-0005 | Implémentation |
| R8 | Les dépendances LLM rendent la CI payante ou instable | Moyenne | Moyen | §23 : fournisseur mock déterministe ; aucun appel externe en test | Implémentation |
| R9 | Dépendance future sous licence « source available » (Sustainable Use, BSL, SSPL) | Moyenne | Élevé (incompatible avec l'AGPL) | Vérifier chaque nouvelle dépendance ; régénérer `docs/legal/DEPENDENCY_LICENSES.md` | Implémentation |
