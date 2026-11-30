# Audit UX

- Date : 2026-11-30
- Méthode : revue experte de 9 écrans sur ordinateur (1440 px) et mobile (390 px), à partir de captures du build de production, et lecture du code. **`OBSERVATION`, pas un test utilisateur** : la gravité est estimée, non mesurée.
- Grille (addendum §4) : comprend-on ce qu'on peut faire, ce que ça apporte, où cliquer ? Vocabulaire ? Nombre de choix ? Prochaine action évidente ? Surcharge ? Fausses fonctionnalités ? Envie de commencer ?

| # | Écran | Problème observable | Conséquence utilisateur | Gravité | Correction | Critère de validation | Statut |
|---|---|---|---|---|---|---|---|
| A1 | Mon cursus | « Enregistré dans la base locale (révision null) » alors que rien n'est enregistré | Message faux et technique ; perte de confiance | Haute | Texte selon l'état réel, sans jargon ; détail technique au survol | Aucun « null », aucun « révision » visible ; tests navigateur | **Corrigé** |
| A2 | Toutes | 13 entrées de menu ; sur mobile, barre horizontale en haut dont la plupart des entrées sont hors écran | Ne sait pas où aller ; entrées invisibles sur mobile | Haute | 5 entrées (Accueil, Mes cours, Apprendre, Réviser, Progrès), autres espaces regroupés ; barre en bas sur mobile + « Plus » | 5 entrées principales ; toutes les pages restent accessibles ; aucun débordement à 320 px | **Corrigé** |
| A3 | Accueil | Les premiers blocs (mission Excel fixe, cours du registre statique) n'utilisent pas les matières saisies par l'apprenant | La prochaine action ne correspond pas à ses cours | Haute | Bloc « Pour tes cours » en tête, calculé sur ses données ; 3 étapes de démarrage si vide | Le bloc reflète les données saisies ; sans données, il explique comment commencer | **Corrigé (partiel)** : les anciens blocs restent sous « Autres activités » |
| A4 | Accueil, Apprendre, Progrès, Studio, Semestre | Jargon : READY, HELD-OUT, P0, baseline, « historique canonique ELOS », « bundle client », « Learning Studio · prototype », « entraînement dérivé », « sources classifiées » | Incompréhensible pour un étudiant non technique | Moyenne | Remplacé (voir [UX_WRITING](UX_WRITING.md)) | Aucun de ces termes visible sur les écrans principaux | **Corrigé** sur les écrans cités |
| A5 | Studio | Réglage « Planificateurs sur ton historique » avec Leitner, FSRS-4.5, log-loss, Brier | Réglage technique au premier plan | Moyenne | « Organiser mes révisions », options « Simple » / « Adaptatif » ; statistiques conservées pour les avancés | Libellés compréhensibles | **Corrigé (partiel)** : le tableau statistique reste affiché |
| A6 | Progrès | Liste de compétences prédéfinies (Excel, anglais…), pas les matières et chapitres de l'apprenant | Ne voit pas sa progression sur ses vrais cours | Haute | « Ma carte du savoir » en tête : une constellation par matière, une étoile par chapitre ; compétences sans preuve regroupées en une liste | Chaque chapitre saisi apparaît avec son niveau | **Corrigé** (tests unitaires `knowledge-map`, captures) |
| A7 | Apprendre | Cartes « Préparation examen Web / SQL » sans aucun lien ni bouton (vérifié dans le code) | Ressemblent à des actions mais ne mènent nulle part | Moyenne | Lier aux matières correspondantes, ou les présenter comme information | Chaque carte a une action ou un style non cliquable | Ouvert |
| A8 | Mon cursus | Vouvoiement, alors que le reste de l'application tutoie | Ton incohérent | Faible | Passer au tutoiement | Un seul registre dans l'application | Ouvert |
| A9 | Mon cursus | La page commence par des formulaires (année, dates, règles de notation) avant tout bénéfice | Effort avant valeur ; page longue sur mobile | Moyenne | Démarrage guidé ([ONBOARDING](ONBOARDING.md)) ; règles de notation repliées | Première activité en moins de 3 min (à mesurer) | Ouvert |
| A10 | Studio | 3 colonnes, 2 modes et 6 onglets visibles d'emblée | Surcharge ; action principale peu claire | Moyenne | Divulgation progressive : importer → poser une question → s'entraîner | Une action principale identifiable | Ouvert |
| A11 | Apprendre, Accueil | Titres en anglais (« Excel CSV Foundations ») | Langues mélangées dans une même interface | Faible | Traduire ou étiqueter « en anglais » quand c'est voulu | — | Ouvert |
| A12 | Navigation | Pas d'entrée « Planning » | — | Info | Non ajoutée : aucun planificateur n'existe ; elle serait une fausse fonctionnalité | — | **Décision** |
| A13 | Accueil | Sous « Autres activités », 6 blocs hérités (semestre, mission Excel, reprise, Daily English, révisions, politique pédagogique, progression) | Page longue ; l'œil se disperse après l'action principale | Moyenne | Regrouper en une liste compacte ou les déplacer vers Apprendre | Accueil tenant en 2 écrans mobiles | Ouvert |
| A14 | Progrès → Séance | Une étoile « Pas encore testé » mène à la séance, mais la séance exige que le document soit présent sur cet appareil ; sinon elle demande de le rattacher | Promesse non tenue au clic | Moyenne | Calculer « prêt » avec la présence réelle du document (bibliothèque Studio) | L'action annoncée sur l'étoile est celle obtenue | Ouvert |
| A15 | Progrès | Deux vocabulaires de niveau : états d'étoile (carte) et statuts de compétence (légende en bas) | Confusion possible entre deux échelles | Faible | Une seule légende, ou séparer clairement « mes cours » / « parcours guidés » | — | Ouvert |
| A16 | Accueil | Carte « Mission du jour » en dégradé vert flouté, plus visible que l'action principale | Hiérarchie inversée ; esthétique générique | Moyenne | Carte calme (papier, bordure fine) | L'action principale reste l'élément le plus saillant | **Corrigé** |
| A17 | Mes cours, Apprendre, Studio, Réviser, Données… | 47 composants portent encore l'ancienne palette `emerald` | Deux identités visuelles selon l'écran | Faible | Migrer écran par écran vers les jetons [DESIGN_SYSTEM](DESIGN_SYSTEM.md) | `grep emerald src` vide | Ouvert |

## Vérifications faites après correction

**Passe « Carnet étoilé » (30 novembre 2026).** Captures avant (main) / après, ordinateur 1440 px et mobile
390 px, avec un apprenant synthétique ; aucun débordement horizontal ; contrastes mesurés (voir
[DESIGN_SYSTEM](DESIGN_SYSTEM.md)) ; 848 tests unitaires et 12 tests navigateur/sécurité/CSP verts sur
base fraîche. Aucun test avec de vrais utilisateurs : les gains de compréhension sont des hypothèses à
vérifier avec le [protocole](USER_TEST_PROTOCOL.md).


Captures après correction (accueil vide, accueil avec cursus, Mon cursus, ordinateur et mobile) ; tests navigateur : routes et accessibilité (contrôles libellés, aucune requête externe), parcours cursus ↔ Studio, séance d'entraînement, synchronisation, sécurité, CSP — tous verts.
