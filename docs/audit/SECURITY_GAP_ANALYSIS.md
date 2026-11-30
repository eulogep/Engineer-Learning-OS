# Analyse des écarts de sécurité

Périmètre : état du dépôt au 2026-11-29, comparé au MASTER PROMPT §28-29 et aux contrats ADR-0002. Le threat model détaillé existant se trouve dans `docs/security/T-0006_THREAT_MODEL.md`.

| # | Constat | Gravité | Preuve | Action proposée |
|---|---|---|---|---|
| S1 | Le dossier `cours université/` (documents académiques) n'était ni suivi ni ignoré par Git : un `git add .` l'aurait versionné | Élevée (confidentialité, droits d'auteur) | `git status` : `?? "cours université/"` | **Corrigé** : règle `/cours universit*/` ajoutée à `.gitignore` (formes NFC et NFD) |
| S2 | En-têtes de sécurité absents | Moyenne en local, élevée en cas d'exposition | `next.config.ts` sans `headers()` | **Corrigé (2026-11-30, ADR-0007 puis ADR-0010)** : en-têtes complets et CSP couvrant scripts, styles, connexions (`connect-src` limité à l'application, Hugging Face et Supabase configuré), workers et médias ; sans nonce (`'unsafe-inline'` pour les scripts de l'App Router) ; `eval` réservé aux workers empaquetés. Vérifié dans Chrome : aucune violation sur 17 routes |
| S3 | Pas de contrôle d'origine centralisé sur `/api/*` | Moyenne (CSRF, DNS rebinding vers le serveur local) | Pas de `proxy.ts` | **Corrigé (2026-11-30, ADR-0007)** : `src/proxy.ts` applique une liste d'hôtes autorisés sur tout `/api` et refuse les requêtes mutantes intersites (`Origin`, `Sec-Fetch-Site`) ; testé en unitaire et en HTTP contre le build de production |
| S4 | Les routes legacy appellent Z.ai (`z-ai-web-dev-sdk`) | Moyenne (sortie de données vers un service externe) | ADR-0001, contexte | Vérifier la désactivation par défaut et le consentement par opération (AGENTS.md) |
| S5 | Nombreux doublons iCloud non suivis (`* 2.ts`, `* 2.tsx`, `.github/workflows 2/`) | Faible | `git status` (ancien dossier iCloud) | **Résolu par le nouveau clone hors d'iCloud** : aucun doublon dans `~/Developer/Engineer-Learning-OS` |
| S6 | Le dossier `MASTER PROMPT — EULOGE LEARNING OS/` n'est pas suivi | Info | `git status` | Le propriétaire décide de le versionner (aucun secret constaté à la lecture) ou de l'ignorer |
| S7 | Données du cursus en `localStorage` non chiffré | Faible (poste local mono-utilisateur, ADR-0002) | ADR-0005 | Acceptable en V1 locale ; à revoir avant multi-appareil |
| S8 | Pas de secret scanner dans le workflow CI | Faible | `.github/workflows/ci.yml` : `lint`, `typecheck`, `test:ci` | **Couvert** : l'application GitHub GitGuardian analyse chaque PR (vérification « GitGuardian Security Checks » observée sur les #35 à #39). Un scanner dans le workflow reste possible en complément |

## Points déjà conformes

- Écoute en loopback par défaut et absence d'exposition réseau approuvée (ADR-0002).
- Gate NotebookLM : approbation par opération, classification `UNKNOWN` bloquante.
- Fichiers `.env*`, bases SQLite, journaux et dossiers de connaissances privés ignorés par Git.
- Le nouveau module `academic-management` valide toutes ses entrées, rejette les imports de version inconnue ou aux références incohérentes, et n'écrase jamais des données corrompues (testé).
