# Audit de licence

Ce document n'est pas un avis juridique.

## État au 2026-11-29 (après décision du titulaire)

| Élément | Licence | Vérification |
|---|---|---|
| Engineer Learning OS (à partir de la branche `feat/master-prompt-phase0`) | **AGPL-3.0-only** | `LICENSE` = texte FSF officiel (SHA-256 `0d96a4ff…abcb0`) ; `package.json` : `"license": "AGPL-3.0-only"` |
| Engineer Learning OS ≤ v0.3.0 | MIT (copies antérieures) | `NOTICE` |
| Engineer Learning OS, v0.3.0 → 2026-11-29 | Licence propriétaire (copies antérieures) | `NOTICE` |
| LearnHarness v0.7.0 | AGPL-3.0-only | `LICENSE` et `package.json` upstream |
| Plugin flashcards LearnHarness | AGPL-3.0-only, dont un sous-ensemble FSRS adapté de `ts-fsrs@5.2.3` (MIT) | `plugins/flashcards/LICENSE`, `FSRS-LICENSE.txt` |
| Dépendances npm de production (502 paquets) | Toutes compatibles : MIT, Apache-2.0, ISC, BSD, LGPL-3.0+, CC-BY-4.0 (données), Unlicense, 0BSD, CC0 | `docs/legal/DEPENDENCY_LICENSES.md` |

## Incompatibilité trouvée et corrigée

`@codesandbox/nodebox` (*Sustainable Use License*, usage commercial restreint) était tiré par `@mdxeditor/editor` → `@codesandbox/sandpack-react`. `@mdxeditor/editor` n'étant importé nulle part, il a été désinstallé (151 paquets retirés).

## Conséquences de l'AGPL

- Le code de LearnHarness peut être repris, avec ses mentions et l'indication des modifications (ADR-0004, stratégie C+).
- Toute personne qui utilise à distance une version modifiée doit pouvoir obtenir le code source correspondant : un lien est affiché en pied de page, le dépôt est public.
- Les données (documents universitaires, exports, audios) ne sont pas couvertes par l'AGPL et ne sont jamais publiées.

## Reste à faire

- SBOM au format CycloneDX ou SPDX.
- Recenser les licences des composants non npm : Docling (Python), modèles ONNX et Whisper, polices.
- Lier le pied de page « Code source » au commit exact du build déployé.
