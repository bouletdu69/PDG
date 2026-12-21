---
idea: "Web app mobile (PWA) gratuite de jeux d'alcool « hard » et recettes de cocktails, habillée d'un QG / Taverne clandestine de nuit en 2.5D illustrée avec les caricatures de la bande"
goal: "Clarifier l'idée et la remettre en question"
status: superseded
superseded_by: "../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
updated: "2026-12-21"
---

> **Archive de cadrage initial — remplacé par [prd-appli-jeux-soiree.md](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md).**
> Ce document conserve la trace de la session de cadrage initiale. Les décisions révisées dans le PRD font foi (en particulier l'échelle officielle `Souka (Facile)`, `India (Normal)`, `Nico (Hard)` et le périmètre V1 de 6 jeux locaux + 1 jeu multijoueur synchronisé : *Le 99*).

## Décisions verrouillées (mises à jour sur le PRD)
- **Support & accès** : Web mobile (PWA) ouverte par lien ou QR code, sans compte obligatoire ni passage par les boutiques d'applications.
- **Positionnement** : Gratuit et ouvert au grand public (coût serveur assumé par le créateur), assumant un ton nettement plus « hard » que les applis existantes.
- **Identité & décor** : QG / Taverne clandestine de nuit en « fausse 3D » (2.5D illustrée fluide, ambiance sombre), avec les caricatures des amis (avec leur accord) comme mascottes dans un style graphique unifié (généré par IA avec charte fixe) + accès rapide permanent en 1 tap vers la liste des jeux.
- **3 zones** : (1) *Table de jeu* (jeux de cartes & dés), (2) *Coin scène / canapé* (jeux d'ambiance, oral, sans matériel), (3) *Comptoir à tireuse / Le Bar* (recettes de cocktails maison).
- **Double mode par jeu** : consultation des règles/variantes seules (si cartes/dés physiques) OU mode « tout sur le téléphone » arbitré par l'appli (1 téléphone partagé OU multijoueur synchronisé selon le jeu).
- **Difficultés** : échelle signature doublée d'un libellé explicite — `Souka (Facile)`, `India (Normal)`, `Nico (Hard)` *(révisée dans le PRD après vérification du catalogue Discord ; initialement notée par erreur `India / Tsuka / Nico`)*.
- **Maintenance** : ajout/codage des nouveaux jeux assuré manuellement par le créateur (~1 h/jeu avec l'IA à partir du Discord de son ami), sans éditeur in-app.
- **Stratégie V1 progressive** : 100 % des 30 jeux Discord importés dès le jour 1 en mode « règles + variantes » + recettes de cocktails au Bar ; mode « tout sur le téléphone » codé en V1 sur **6 jeux locaux + 1 jeu en multijoueur synchronisé (*Le 99*)** *(périmètre précisé dans le PRD par rapport à l'estimation initiale « 3 à 5 jeux »)*, puis ajout progressif.

## Options rejetées
- **App native iOS/Android & vraie 3D lourde** : recrée la friction d'installation (« tout le monde n'a pas Discord »), risque de refus stores (alcool/privé) et lourdeur en 4G mobile.
- **Modèle payant / mur payant** : contraire à la mission de proposer gratuitement ce que les autres font payer.
- **Restriction à 1 seul téléphone partagé** : certains jeux exigent du multijoueur synchronisé (ex. mains cachées).
- **Éditeur de jeux in-app** : inutile puisque le créateur assume l'ajout manuel depuis Discord.
- **Classement de joueurs en V1** : inutile en mondial (triche, risque légal), incompatible avec le mode « règles seules » sur cartes physiques.
- **Décor « ferme de jour »** : trop sage pour un positionnement « hard » et inadapté à l'usage nocturne.
- **Lancement tout-ou-rien** : trop risqué de coder tous les jeux avant une première vraie soirée test.

## Points de vigilance initiaux
- **Couche temps réel en soirée** : les salons multijoueur synchronisés (latence, reconnexions sur mauvais réseau) compliquent l'objectif « ~1 h par jeu avec l'IA » sur ces jeux.
- **Facture serveur à charge** : si le site gratuit perce auprès du public, les coûts d'hébergement temps réel montent à la charge du créateur.
- **Goulot de maintenance unique** : décalage possible entre les nouveaux jeux inventés par l'ami sur Discord et leur intégration par le créateur.
- **Cadre public & vie privée** : supprimer tout nom/prénom civil issu du Discord et inclure un avertissement de majorité (18+) et de consommation responsable.
