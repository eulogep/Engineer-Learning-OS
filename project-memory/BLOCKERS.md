# Bloqueurs

| ID | Bloqueur | Impact | Qui débloque |
|---|---|---|---|
| B1 | ~~Dépôt dans iCloud~~ | **Résolu le 2026-11-29** : dépôt recloné dans `~/Developer/Engineer-Learning-OS` ; typecheck en 7 s | — |
| B2 | Des données locales non versionnées de l'ancienne copie (base SQLite locale, sources et registres privés, audio personnel, fichiers `.env` locaux) n'ont pas été récupérées | Base locale et sources privées absentes du nouveau dépôt | Titulaire : corbeille iCloud Drive (30 jours) ou Time Machine. L'inventaire détaillé est conservé hors dépôt |
| B3 | 11 paquets avec scripts d'installation non approuvés par npm (Prisma, sharp, onnxruntime-node, @swc/core…) | `sharp` et `onnxruntime-node` peut-être non fonctionnels à l'exécution ; client Prisma généré manuellement | Titulaire : `npm install-scripts ls`, puis approuver les paquets de confiance |
