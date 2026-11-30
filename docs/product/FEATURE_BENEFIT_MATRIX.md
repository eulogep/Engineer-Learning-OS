# Matrice fonctionnalité → bénéfice → preuve

Règle : un bénéfice n'est affiché ou promis que si la colonne « Preuve » est remplie.

| Fonctionnalité technique | Bénéfice pour l'étudiant | Preuve que le produit le fournit | Statut |
|---|---|---|---|
| Recherche dans les passages + citation vérifiée | Pose des questions directement à tes cours, avec la page | Studio « Réponse sourcée » ; tests `learning-studio` (citations vérifiées) | Disponible |
| Import PDF/Markdown/texte, OCR local | Ajoute tes cours, même scannés | Studio « Importer un cours » ; tests `ocr-import`, `import-and-exam` | Disponible |
| Gestion universitaire (`academic-management`) | Range tes matières, chapitres, examens et notes | Page « Mes cours » ; tests `academic-management` | Disponible |
| QCM et questions ouvertes générés depuis tes documents | Entraîne-toi sur ton propre cours | Séance `/academic/practice` ; tests `chapter-mastery`, E2E séance | Disponible |
| Indices gradués | Avance quand tu bloques, sans avoir la réponse | Bouton « Demander un indice » ; E2E | Disponible |
| Correction par grille + source citée | Comprends ce qui manquait dans ta réponse | Idées présentes / manquantes + définition et page | Disponible |
| Estimation `chapter-mastery-v2` | Sache ce que tu maîtrises vraiment, sans illusion | Niveau par chapitre, plafond honnête ; tests unitaires | Disponible |
| Bloc « Aujourd'hui » (règle déterministe) | Sache quoi travailler aujourd'hui | Accueil « Pour tes cours » ; tests `today-plan` | Disponible |
| Répétition espacée (Leitner, FSRS-4.5, FSRS-6) | Révise au bon moment | Cartes du Studio ; tests `fsrs6` | Disponible |
| Persistance SQLite + synchronisation | Tes données sont sauvegardées sur ton ordinateur | Ligne d'état ; tests SQLite et navigateur | Disponible |
| Rétention après 7 jours | Vérifie que tu t'en souviens vraiment | Proposition du chapitre une semaine plus tard ; tests `today-plan` | Disponible |
| Graphe de connaissances | Découvre tes lacunes et prérequis | Prérequis déduits dans le Studio uniquement | Partiel — ne pas promettre |
| Planning adaptatif | Sache quoi faire cette semaine | — | **Absent — ne pas promettre** |
| Examens adaptatifs | Entraîne-toi comme le jour de l'examen | Examen blanc chronométré du Studio (non adaptatif) | Partiel — dire « examen blanc » |
| Diagnostic des erreurs de raisonnement | Identifie ce qui te bloque | — | **Absent — ne pas promettre** |
| Exercices d'application (calcul, code) | Prouve que tu sais appliquer | — (T-ELOS-010) | **Absent — ne pas promettre** |
