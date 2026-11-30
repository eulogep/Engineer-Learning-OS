# Design system — « Carnet étoilé »

Identité visuelle d'Engineer Learning OS depuis la passe UX de novembre 2026. Hybride de deux pistes
explorées sur canevas : **A — Carnet de bord** (papier, encre, surligneur) pour l'usage quotidien, et
**B — Constellation** (carte nocturne) réservée à un seul endroit où la métaphore porte du sens :
la carte de ce que l'apprenant maîtrise.

## Principes

1. **Une action principale par écran.** Elle porte l'ombre d'encre (`.ink-card`) et le seul bouton plein.
   Tout le reste est secondaire : bordure fine, lien souligné.
2. **La métaphore doit informer, pas décorer.** Les étoiles n'apparaissent que là où elles codent un
   niveau de maîtrise réel (`src/main/knowledge-map.ts`). Pas d'étoiles d'ambiance.
3. **Jamais la couleur seule** (WCAG 1.4.1). Chaque état d'étoile a une forme distincte et un libellé.
4. **Calme.** Pas de dégradé décoratif, de flou, de glassmorphism, de confettis ni de compteur de série.
   Les ombres sont plates et décalées (encre), jamais diffuses.
5. **Honnêteté.** Une estimation est présentée comme telle (« Estimation à partir de tes séances… »).

## Jetons (`src/app/globals.css`, `@theme inline`)

| Jeton | Valeur | Usage |
| --- | --- | --- |
| `paper` | `#f6f3ec` | Fond de l'application |
| `paper-line` / `rule` | `#e4ddcf` / `#ddd5c5` | Lignes de cahier, bordures |
| `ink` / `ink-deep` | `#1d3a8a` / `#122660` | Action principale, navigation active, liens, focus |
| `clay` | `#9a3f17` | Annotations manuscrites (date, examen proche) |
| `highlight` | `#f9e27d` | Surligneur sur l'objet de l'action (« S'entraîner : **Adressage IP** ») |
| `night` / `night-raised` / `night-line` | `#0b1020` / `#121a31` / `#2c3757` | Carte du savoir uniquement |
| `starlight` / `moon` | `#f5c15c` / `#aeb7cc` | Étoiles et texte secondaire sur `night` |

Classes utilitaires (`@layer components`) : `.paper-lines`, `.ink-card`, `.highlight`.

## Typographie (`src/app/layout.tsx`, `next/font` auto-hébergé)

- **Fraunces** (`font-display`, 500/700) : titres de page et titres d'action.
- **Caveat** (`font-hand`, 600) : annotations courtes uniquement — date du jour, « Mission du jour »,
  intertitres « Où j'en suis », « Autres activités », échéance d'examen. Jamais pour un paragraphe ni un bouton.
- **Geist** : tout le texte courant et les contrôles.

## Composants

| Composant | Fichier | Rôle |
| --- | --- | --- |
| `TodayPlanCard` | `src/components/learning-os/TodayPlanCard.tsx` | Accueil : action principale, actions secondaires (révision en « post-it »), résumé « Où j'en suis » |
| `KnowledgeMap`, `StarGlyph` | `src/components/learning-os/KnowledgeMap.tsx` | Progrès : une constellation par matière, une étoile par chapitre |
| `useLearnerData` | `src/components/learning-os/useLearnerData.ts` | Lecture réactive des données locales (cursus, maîtrise, Studio) |
| Points de progression | `ChapterPracticeView.tsx` | Séance : un point par question (vide, encre = réussi, argile = manqué, anneau = en cours) |

### États d'une étoile

| État | Forme | Libellé | Destination |
| --- | --- | --- | --- |
| `UNPREPARED` | anneau pointillé | À préparer | `/academic` |
| `UNTESTED` | point gris | Pas encore testé | séance du chapitre |
| `DISCOVERY` | anneau | Découverte | séance |
| `ACQUIRING` | demi-disque | En acquisition | séance |
| `UNDERSTOOD` | disque plein + halo | Compris | séance |
| `RETAINED` | disque + rayons | Compris et retenu | séance |

## Accessibilité — contrastes mesurés

| Paire | Ratio | Seuil |
| --- | --- | --- |
| `ink` sur `paper` | 9,36:1 | 4,5 |
| `clay` sur `paper` | 6,12:1 | 4,5 |
| blanc sur `ink` | 10,37:1 | 4,5 |
| `slate-600` sur `paper` | 6,84:1 | 4,5 |
| `moon` sur `night` | 9,42:1 | 4,5 |
| `starlight` sur `night` | 11,42:1 | 3 (graphique) |
| point « Pas encore testé » sur `night` | 5,07:1 | 3 (graphique) |
| bord `slate-500` d'un point vide sur blanc | 4,76:1 | 3 (graphique) |

Autres règles : cibles tactiles ≥ 44 px (`min-h-11`), focus visible en `ink` (ou `starlight` sur `night`),
étoiles décoratives en `aria-hidden` avec libellé complet sur le lien, `prefers-reduced-motion` respecté
globalement.

## Responsive

Mobile d'abord : navigation à 5 entrées en bas d'écran, constellations en grille 2–3 colonnes, ligne
reliant les étoiles et décalages verticaux seulement à partir de `md`. Aucun débordement horizontal
mesuré à 390 px sur Accueil, Progrès et Séance.

## À ne pas faire

- Ajouter `night` ou des étoiles ailleurs que sur la carte du savoir et son résumé d'accueil.
- Utiliser Caveat pour plus d'une ligne, ou pour une information indispensable sans équivalent lisible.
- Réintroduire des teintes `emerald` : l'ancienne palette est remplacée ; les composants hérités qui la
  portent encore sont listés dans [UX_AUDIT](UX_AUDIT.md).
