# Proposition de valeur

## Version de travail `HYPOTHÈSE`

- **Titre** : « Ne révise plus au hasard. »
- **Sous-titre** : « Transforme tes cours en exercices et en révisions, avec la source de chaque réponse. »

Le sous-titre proposé par l'addendum (« …en leçons interactives, exercices et révisions personnalisées ») promet des **leçons interactives** que le produit ne génère pas encore (pas de parcours pédagogique guidé pas à pas). Il est donc reformulé pour ne promettre que ce qui existe. `DÉCISION`

Le titre est utilisé dans l'accueil de l'application (`src/app/page.tsx`). Il n'a été validé par **aucun** utilisateur.

## Variantes à tester (compréhension en moins de 10 s)

| # | Titre | Sous-titre |
|---|---|---|
| A | Ne révise plus au hasard. | Transforme tes cours en exercices et en révisions, avec la source de chaque réponse. |
| B | Sache quoi réviser aujourd'hui. | Ajoute tes cours : l'application te dit quoi travailler et vérifie ce que tu as retenu. |
| C | Tes cours deviennent des exercices. | Importe un PDF, entraîne-toi, vois ce que tu maîtrises vraiment. |

Critère : un participant reformule correctement le bénéfice après 10 s d'exposition (protocole dans [USER_TEST_PROTOCOL](USER_TEST_PROTOCOL.md)). Ne pas retenir une variante parce qu'elle « sonne bien ».

## Promesses autorisées et interdites

| Autorisé (prouvé) | Interdit (non prouvé) |
|---|---|
| Questions tirées de **tes** documents, avec la page citée | « L'IA comprend tout ton cours » |
| Tes données restent sur ton ordinateur | « Réussis tes examens », « +X % de réussite » |
| Révisions planifiées (Leitner, FSRS) | « Méthode scientifiquement prouvée pour toi » |
| Estimation honnête, jamais de faux 100 % | Témoignages, avis, nombres d'utilisateurs |

## Page d'accueil publique (landing)

**Non réalisée**, volontairement : aucun déploiement public n'est décidé, et une landing exige des captures réelles et des preuves. Structure prévue (addendum §8) : proposition de valeur → bénéfice → démonstration (captures réelles) → appel à l'action → formats compatibles (PDF, Markdown, texte, images via OCR) → 3 étapes (« Importe ton cours · Apprends à ton rythme · Vérifie ce que tu maîtrises ») → cas d'usage → avantages → preuves disponibles → offres (aucune) → FAQ → appel final. `HYPOTHÈSE`

### FAQ (réponses limitées à ce qui existe)

- **Puis-je importer mes propres cours ?** Oui : PDF, Markdown, texte ; les PDF scannés passent par une reconnaissance de texte locale.
- **Quelles matières ?** Toutes celles que tu crées ; les questions dépendent des notions et documents que tu ajoutes.
- **Sur téléphone ?** L'interface est adaptée au mobile ; les données vivent sur l'appareil où tu les as saisies.
- **L'IA peut-elle se tromper ?** La correction des questions ouvertes repose sur des mots clés : elle peut sous-noter une bonne explication. Tu peux contester une correction.
- **Mes documents sont-ils privés ?** Ils restent sur ton ordinateur. Rien n'est envoyé à un service externe sans ton action explicite.
- **Comment mes progrès sont-ils mesurés ?** Uniquement par tes exercices réussis ; un QCM prouve que tu reconnais une notion, pas que tu sais l'appliquer.
- **Hors connexion ?** En partie : les pages déjà ouvertes restent disponibles et tes données sont sur ton appareil ; le premier téléchargement du modèle de transcription vocale demande une connexion.
- **Gratuit ?** Logiciel libre (AGPL-3.0), aucune offre payante.
