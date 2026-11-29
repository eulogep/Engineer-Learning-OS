# Conformité AGPL-3.0

Ce document n'est pas un avis juridique.

## Décision

Le 2026-11-29, le titulaire des droits a choisi de distribuer Engineer Learning OS sous `AGPL-3.0-only` (ADR-0004). Le titulaire peut changer la licence de son propre code. Les copies déjà obtenues sous MIT (≤ v0.3.0) ou sous la licence propriétaire gardent leurs conditions d'origine.

## Ce qui est en place

| Obligation | Mise en œuvre | Vérification |
|---|---|---|
| Texte de licence intégral | `LICENSE` = texte officiel de la FSF | SHA-256 `0d96a4ff68ad6d4b6f1f30f713b18d5184912ba8dd389f86aa7710db079abcb0`, identique à https://www.gnu.org/licenses/agpl-3.0.txt |
| Identifiant SPDX | `package.json` et `package-lock.json` : `"license": "AGPL-3.0-only"` | `git grep '"license"'` |
| Mentions de copyright et historique | `NOTICE`, README (section *License*) | Lecture |
| Accès visible au code source (art. 13) | Pied de page de toutes les pages : liens « AGPL-3.0 » et « Code source » vers le dépôt public | `src/components/app-shell/AppShell.tsx` |
| Dépendances compatibles | Inventaire de 502 paquets de production, aucune licence incompatible | `docs/legal/DEPENDENCY_LICENSES.md` |
| Notices tierces | `THIRD_PARTY_NOTICES.md` | Lecture |

## Règles pour la suite

1. **Code repris d'un projet AGPL ou GPL** (dont LearnHarness) : conserver les en-têtes de copyright et de licence, ajouter en tête de fichier la mention `Modified by Euloge Mabiala, <date>: <résumé>`, noter le commit d'origine dans `THIRD_PARTY_NOTICES.md`.
2. **Nouvelle dépendance** : vérifier sa licence avant de l'ajouter. Les licences « source available » (Sustainable Use, BSL, SSPL, Commons Clause, CC-BY-NC) sont **refusées**.
3. **Déploiement accessible à d'autres personnes** : le lien « Code source » doit pointer vers la version exacte déployée (tag ou commit), et le dépôt doit être public au moment du déploiement. À faire avant toute mise en ligne : injecter le SHA de build dans le lien.
4. **Données** : l'AGPL couvre le code, pas les données. Documents universitaires, exports personnels, bases locales et audios ne sont **jamais** publiés au titre de la conformité (AGENTS.md, MASTER PROMPT §5).
5. **Pas de découpage artificiel en services** pour isoler du code AGPL : le MASTER PROMPT §5 l'interdit.

## Limites

- L'inventaire couvre les dépendances npm de production. Les outils Python (Docling, `.venv-docling`), les modèles ONNX et les polices restent à recenser.
- Aucune SBOM au format CycloneDX ou SPDX n'est encore générée (backlog).
