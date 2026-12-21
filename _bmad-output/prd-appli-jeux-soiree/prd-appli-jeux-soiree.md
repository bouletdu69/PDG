---
title: "Appli de jeux de soirée — Taverne clandestine (PWA)"
template: prd
label: "Initiative PRD"
version: 1.6.0
status: final
created: "2026-12-20"
updated: "2026-12-21"
sources:
  - "../forge-appli-jeux-soiree/forge-appli-jeux-soiree.md"
  - "../backup-discord-jeux.md"
---

# Appli de jeux de soirée — Taverne clandestine (PWA)

## Table des matières

- [Problème et utilisateurs](#problème-et-utilisateurs) — contexte, enjeu V1 entre amis, profils et non-utilisateurs
- [OKRs](#okrs) — paliers Passable / Bon / Excellent et contre-métriques des soirées test
- [Périmètre et non-objectifs](#périmètre-et-non-objectifs) — inclus V1, plus tard et hors périmètre définitif
- [Invariants](#invariants) — 7 règles binaires non négociables héritées par chaque épique
- [Noms partagés et coutures](#noms-partagés-et-coutures) — modèle de données commun et intégrations externes
- [Parcours](#parcours) — flux utilisateurs `UJ-1` à `UJ-4` et schéma de bout en bout
- [Matrice des capacités](#matrice-des-capacités) — lien entre `CAP-1..5`, épiques et OKRs
- [Carte des épiques](#carte-des-épiques) — tranches livrables `E01` à `E04`, notes par épique et ordre d'attaque
- [Décisions différées et risques](#décisions-différées-et-risques) — registre central `OQ-1..5` et risques globaux

## Problème et utilisateurs

Ce document cadre l'initiative pour les personnes qui vont concevoir, architecturer et coder la PWA, à partir de l'archive de cadrage [forge-appli-jeux-soiree.md](../forge-appli-jeux-soiree/forge-appli-jeux-soiree.md) et du catalogue brut [backup-discord-jeux.md](../backup-discord-jeux.md).

- **Le problème :** Les 30 jeux maison de la bande dorment sur Discord ; en soirée, tout le monde n'a pas Discord, les règles prennent trop de temps à retrouver et les applis existantes sont payantes, trop sages ou imposent une installation par les boutiques d'applications.
- **Ce que c'est :** Une web app mobile (PWA) gratuite de jeux d'alcool au ton assumé « hard » et de recettes de cocktails maison, habillée en QG / Taverne clandestine de nuit en 2.5D illustrée avec les caricatures de la bande.
- **Enjeu V1 :** Usage entre amis en vraies soirées test (« entre nous pour le moment »), avec un socle prêt pour une ouverture publique gratuite ultérieure.
- **Utilisateurs :**
  - **L'hôte de soirée** (créateur ou ami) : ouvre un jeu ou crée un salon QR code en quelques secondes sans friction.
  - **Les joueurs autour de la table** : lisent une règle, jouent sur 1 téléphone partagé ou scannent un QR code en invité (ou avec leur compte) pour une partie multi-téléphones.
  - **Le barman de la soirée** : consulte une recette de cocktail maison au Comptoir à tireuse.
- **Non-utilisateurs :** Mineurs, joueurs cherchant un jeu mobile compétitif à classement mondial, ou créateurs voulant éditer des règles dans l'appli.

## OKRs

Les résultats ci-dessous sont jugés par le créateur et la bande lors des premières vraies soirées test sur le terrain.

### Objectif 1 : Remplacer Discord et les applis payantes dès la première vraie soirée test

| ID | Mesure | Actuel | Passable (seuil de sortie) | Bon (cible V1) | Excellent (horizon long) | Mesure en prod & moment | Épiques |
|---|---|---|---|---|---|---|---|
| **OKR-1 — Vitesse d'accès au jeu** | Temps entre l'ouverture du lien ou QR code et le lancement d'une règle ou partie locale | > 60 s (recherche Discord ou installation d'app) | ≤ 30 s | ≤ 15 s | ≤ 8 s (PWA en cache) | Chronométrage terrain + événements `session_start -> game_launch` (tamponnés hors-ligne puis envoyés au retour réseau), lus après soirée test | `E01`, `E03` |
| **OKR-2 — Adoption sur une vraie soirée** | Part des jeux lancés pendant la soirée via la PWA plutôt que Discord ou une autre app | 0 % | ≥ 50 % des parties de la soirée | ≥ 80 % des parties (dont au moins 1 partie complète du **99** en multi QR) | 100 % sur 3 soirées d'affilée sans retour au Discord | Débrief terrain + événements `game_launch`, `local_game_finish` et `room_finish` après soirée test | `E01`, `E03`, `E04` |
| **OKR-3 — Fiabilité du salon QR code** | Part des parties multijoueur (**Le 99**) lancées qui arrivent au bout sans crash ni blocage réseau | N/A | ≥ 80 % avec reconnexion auto | ≥ 95 % avec reconnexion < 5 s et 0 désynchro de tour | ≥ 99 % même en 4G instable | Journal d'erreurs du serveur de salon + `room_reconnect` / `room_finish` + débrief fin de soirée | `E04` |
| **OKR-4 — Utilité du compte optionnel** | Part des joueurs de la bande qui reviennent connectés (personnage, favoris, historique) à la 2e soirée | 0 % | ≥ 30 % sans bloquer aucun invité | ≥ 60 % | ≥ 80 % | Comptage `auth_state` (`connecte` vs `guest`) sur 30 jours minimum pour comparer 2 à 3 soirées consécutives | `E02` |

### Contre-métriques
- **Zéro abandon sur l'écran de connexion** (protège **Vitesse d'accès au jeu (`OKR-1`)** et **Utilité du compte optionnel (`OKR-4`)**) : aucun joueur invité ne quitte l'application à cause d'une demande de connexion bloquante (suivi via `auth_drawer_dismissed` vs abandons de session).
- **Légèreté de la Taverne 2.5D** (protège **Vitesse d'accès au jeu (`OKR-1`)**) : le décor illustré ne ralentit ni le chargement sur mobile 4G ni l'accès rapide en 1 tap.

## Périmètre et non-objectifs

### Inclus en V1
- PWA mobile accessible par lien ou QR code, sans passage par les boutiques d'applications.
- **Accès invité complet + compte optionnel** (compte du jeu ou Google) : tout joueur navigue, lance un jeu local ou rejoint un salon QR code en invité ; le compte optionnel conserve un **petit personnage personnalisé**, les **jeux favoris** et l'**historique de parties**.
- Décor QG / Taverne clandestine de nuit en 2.5D illustrée avec caricatures de la bande (charte IA fixe) + accès rapide permanent en 1 tap vers la liste des jeux.
- 3 zones : **Table de jeu** (cartes & dés), **Coin scène / canapé** (ambiance, oral, sans matériel), **Comptoir à tireuse / Le Bar** (recettes de cocktails maison).
- 100 % des **30 jeux** du Discord ([backup-discord-jeux.md](../backup-discord-jeux.md)) importés dès le jour 1 en mode « règles + variantes » + recettes de cocktails au Bar *(liste des recettes fournie avant le développement de `E01`)*.
- Échelle de difficulté officielle doublée d'un libellé explicite : **`Souka (Facile)`**, **`India (Normal)`**, **`Nico (Hard)`** *(les jeux à règle unique ou à 2 variantes affichent uniquement leurs variantes existantes ; variante par défaut : `india` si présente, sinon la première variante disponible)*.
- Mode « tout sur le téléphone » codé en V1 :
  - **6 jeux phares locaux (1 téléphone partagé / aide de table)** : **Kinito**, **Wizz Wazz Wouzz**, **Jeu des duels**, **Précho**, **Chiffou-doigts (et v2)**, **Finito**.
  - **1 jeu phare en multijoueur synchronisé (salon QR code)** : **Le 99**.
- Cadre responsable minimal : avertissement de majorité (18+) et mention sanitaire française dès la V1, plus mentions légales et confidentialité accessibles hors jeu dès `E02`.

### Plus tard (et condition d'entrée)
- **Ouverture au grand public** : après validation sur au moins une vraie soirée test entre amis, purge complète des noms/prénoms civils du Discord (`INV-7`), recueil des accords de droit à l'image (`OQ-4`) et validation des seuils de capacité serveur (`OQ-5`).
- **Extension du mode « tout sur le téléphone »** aux 23 autres jeux du catalogue (dont *Pyramide de l'ivresse*, *Le podeck*, *Dutch*, *L'autobus*…) : ajout manuel progressif par le créateur (~1 h/jeu avec l'IA) selon les jeux les plus joués en soirée.

### Jamais (hors périmètre définitif)
- Application native iOS / Android ou vraie 3D lourde.
- Modèle payant, abonnement ou mur payant.
- Restriction exclusive à 1 seul téléphone partagé.
- Éditeur de jeux in-app.
- Classement mondial de joueurs.
- Décor « ferme de jour ».
- Lancement tout-ou-rien codant 100 % des jeux avant une première soirée test.

## Invariants

- **INV-1 — Gratuité totale :** La PWA doit ouvrir tous les jeux, modes et recettes de cocktails sans paiement ni mur payant.
- **INV-2 — Accès invité sans friction :** La PWA doit permettre de lire les règles, jouer en local ou rejoindre un salon QR sans compte.
- **INV-3 — Accès rapide 1 tap :** La PWA doit afficher un accès en 1 tap vers les jeux et respecter le seuil Passable de **vitesse d'accès au jeu (`OKR-1`)**.
- **INV-4 — Confidentialité des mains cachées :** SI un jeu distribue des cartes privées, ALORS le serveur de salon ne doit jamais les envoyer aux autres joueurs avant révélation.
- **INV-5 — Résilience réseau en salon :** SI un joueur perd sa connexion en multijoueur, ALORS le serveur de salon doit garder sa main et son tour jusqu'à sa reconnexion pendant la fenêtre de grâce (`120 s`), avec relais hôte automatique si l'hôte coupe (`AD-6`, `ST-4`).
- **INV-6 — Avertissement majeur :** La PWA doit afficher un avertissement de majorité (18+) et de consommation responsable (« L'abus d'alcool est dangereux pour la santé, à consommer avec modération. ») avant la première session.
- **INV-7 — Anonymisation avant ouverture publique :** SI le contenu Discord passe en accès public, ALORS la PWA doit exclure tout nom ou prénom civil sur l'ensemble du catalogue (fiches de jeux, variantes, recettes du Bar, textes `E03` et registre d'avatars).

## Noms partagés et coutures

### Noms partagés (touchés par plusieurs épiques)

| Nom partagé | Définition | États majeurs | Système source |
|---|---|---|---|
| **Jeu** | Une des entrées du catalogue (métadonnées, zone unique stricte `table_de_jeu` ou `scene_canape`, variantes, mode numérique disponible). | `regles_seules`, `jouable_local`, `jouable_multi` | Catalogue statique PWA (`E01`, lu par `E02`, `E03`, `E04`) |
| **Difficulté** | Niveau d'intensité d'une partie ou d'une variante de règles (défaut : `india` si présente, sinon 1re variante). | `souka` (Facile), `india` (Normal), `nico` (Hard), `unique` | Catalogue statique PWA (`E01`, utilisé par `E03`, `E04`) |
| **Zone** | Espace cliquable de la Taverne 2.5D qui regroupe les contenus. | `table_de_jeu`, `scene_canape`, `le_bar` | Catalogue statique PWA (`E01`) |
| **Joueur** | Participant actif d'une session, authentifié ou invité. | `guest` (éphémère), `connecte` (compte jeu ou Google) | Service d'authentification / Profil (`E02`, consommé par `E03`, `E04`) |
| **Profil** | Identité persistante d'un joueur connecté (pseudo, petit personnage personnalisé, jeux favoris). `incomplet` = compte créé sans personnalisation encore validée (valeurs par défaut proposées au tiroir Profil). | `incomplet`, `actif` | Base Profils (`E02`, lu par `E01`, `E04`) |
| **Session de partie** | Partie jouée (locale ou multijoueur) pour un jeu et une difficulté donnés. Seules les parties `terminee` sont comptées dans l'historique joueur ; les sessions `abandonnee` (départ anticipé, retrait ou expiration) sont ignorées de l'historique afin d'éviter les entrées orphelines. | `en_attente`, `en_cours`, `terminee`, `abandonnee` | Moteur local (`E03`, mis en file hors-ligne si besoin) / Serveur de salon (`E04`), archivée dans Historique (`E02`) |
| **Salon QR** | Instance multijoueur temps réel identifiable par code / QR code, portant les joueurs et l'état du jeu. | `ouvert`, `en_cours`, `termine`, `expire` | Serveur temps réel (`E04`, relié aux Profils `E02`) |
| **Recette** | Fiche cocktail maison affichée au Comptoir à tireuse (Le Bar). | `publiee` | Catalogue statique PWA (`E01`) |

```mermaid
erDiagram
  ZONE ||--o{ JEU : contient
  ZONE ||--o{ RECETTE : expose
  JOUEUR ||--o| PROFIL : possede
  PROFIL }o--o{ JEU : marque_en_favori
  JEU ||--o{ SESSION_PARTIE : instancie
  SALON_QR ||--|| SESSION_PARTIE : synchronise
  JOUEUR }o--o{ SESSION_PARTIE : participe
```

### Coutures externes (systèmes hors périmètre)

| Système externe | Ce qui traverse la couture | Propriétaire |
|---|---|---|
| **Google OAuth** | Jeton d'identité pour la connexion optionnelle par compte Google | Google |
| **Serveur Discord de la bande** | Export manuel des règles de jeux et recettes (aucune synchronisation automatique en V1) | Créateur / ami auteur |
| **Hébergement PWA & Temps réel** | Déploiement statique PWA + connexions WebSocket / temps réel des salons QR et stockage profils/historique | Créateur |

```mermaid
flowchart LR
  Discord[Discord de la bande] -. Export manuel .-> PWA[PWA Taverne 2.5D]
  PWA <--> Auth[Service Auth & Profils]
  Auth <--> Google[Google OAuth]
  PWA <--> RT[Serveur Temps Réel Salons QR]
  RT --> Hist[Historique Parties]
  PWA --> Hist
```

## Parcours

```mermaid
flowchart LR
  A[Lien ou QR code] --> B{Compte ou Invité ?}
  B -->|Invité immédiat| C[Taverne 2.5D ou Liste 1 tap]
  B -->|Compte jeu / Google| C
  C -->|Le Bar| D[Recette cocktail]
  C -->|Jeu règles seules| E[Fiche règles Souka / India / Nico]
  C -->|Jeu local 1 tel| F[Partie arbitrée sur 1 téléphone]
  C -->|Jeu multi : Le 99| G[Création salon + QR code]
  G --> H[Autres joueurs scannent : Invité ou Compte]
  H --> I[Partie synchronisée Le 99]
  F --> J[Fin de partie -> Historique si connecté]
  I --> J
```

- **UJ-1 — Lancer un jeu ou lire des règles vite fait :** Un joueur ouvre le lien de la PWA (en invité ou connecté), entre par la Taverne 3 zones ou l'accès rapide 1 tap, choisit un des 30 jeux et sa difficulté (`Souka / India / Nico`), puis lit les règles (`E01`) ou lance la partie sur 1 téléphone parmi les 6 jeux phares (`E03`).
- **UJ-2 — Lancer Le 99 en multijoueur QR code :** L'hôte choisit **Le 99**, crée un salon et affiche le QR code ; chaque joueur scanne, rejoint en invité ou avec son compte (`E02`), reçoit ses 4 cartes privées et joue la partie synchronisée jusqu'au bout (`E04`).
- **UJ-3 — Consulter Le Bar :** Un joueur tape sur le Comptoir à tireuse pour lire une recette de cocktail maison (`E01`).
- **UJ-4 — Revenir avec son profil de bande :** Un joueur se connecte (compte du jeu ou Google) pour retrouver son petit personnage personnalisé, ses jeux favoris et son historique de parties (`E02`).

## Matrice des capacités

| ID | Capacité | Épiques propriétaires | OKRs ciblés |
|---|---|---|---|
| **CAP-1** | **Taverne 2.5D & accès rapide 1 tap** (décor 3 zones, caricatures, avertissement majeur) | `E01` | `OKR-1`, `OKR-2` |
| **CAP-2** | **Catalogue complet des 30 règles & Le Bar** (variantes `Souka / India / Nico` et recettes cocktails) | `E01` | `OKR-1`, `OKR-2` |
| **CAP-3** | **Identité optionnelle & continuité joueur** (compte jeu / Google, mode invité, personnage personnalisé, favoris, historique) | `E02` | `OKR-4` |
| **CAP-4** | **Jeux arbitrés sur 1 téléphone** (moteur local + 6 jeux phares V1) | `E03` | `OKR-1`, `OKR-2` |
| **CAP-5** | **Multijoueur synchronisé par QR code** (salon temps réel, reconnexion, mains privées + **Le 99**) | `E04` | `OKR-2`, `OKR-3` |

## Carte des épiques

**Premier épique choisi : `E01` (Taverne 2.5D, Catalogue des 30 règles et Le Bar)** — socle autonome immédiatement testable en vraie soirée dès le premier jalon, sur lequel se greffent ensuite `E02`, `E03` et `E04`. *(Point de vigilance principal : la couche temps réel sur réseau mobile dans `E04`.)*

### E01: Taverne 2.5D, Catalogue des 30 règles et Le Bar
- **Capacités :** `CAP-1`, `CAP-2`
- **Livraison :** Livre la PWA sombre en 2.5D illustrée (3 zones + caricatures + accès rapide 1 tap + avertissement majeur), les 30 jeux du Discord en mode règles/variantes (`Souka / India / Nico`) et les recettes de cocktails au Bar, pour toute la bande dès la première soirée.
- **Résultat vérifiable :** Un joueur ouvre le lien sur mobile en invité et consulte n'importe laquelle des 30 fiches de règles ou une recette du Bar en moins de 15 s.
- **OKRs ciblés :** `OKR-1`, `OKR-2` — **Dépendances :** Aucune (socle autonome).
- **À traiter dans cet épique :**
  - Intégrer `OQ-1` (recettes du Bar) et lever `OQ-2` (fiches Discord incomplètes + gestion des jeux à 1–2 variantes avec défaut `india` sinon première variante).
  - Affecter chaque jeu à une zone unique stricte (`table_de_jeu` vs `scene_canape`) et interpoler dynamiquement tous les compteurs UI (`{totalCount}`, `{playableCount}`).
  - Mettre en place le garde-fou automatisé `INV-7` (`AD-8`) sur tout le catalogue.

### E02: Comptes optionnels, Personnage et Historique
- **Capacités :** `CAP-3`
- **Livraison :** Ajoute la connexion optionnelle (compte du jeu ou Google) sans jamais bloquer les invités, avec petit personnage personnalisé, jeux favoris et historique de parties pour les joueurs de la bande qui veulent retrouver leur profil d'une soirée à l'autre.
- **Résultat vérifiable :** Un joueur crée son compte ou se connecte via Google, personnalise son personnage, marque des favoris et retrouve son historique après une partie, tandis qu'un invité accède à tout sans compte.
- **OKRs ciblés :** `OKR-4` — **Dépendances :** S'appuie sur le catalogue `E01`.
- **À traiter dans cet épique :**
  - Couvrir le cycle de vie complet du compte : déconnexion (avec purge du cache profil/favoris local sur téléphone partagé), liaison automatique de compte (*account linking*) sur e-mail vérifié entre compte jeu et Google OAuth, suppression de compte et de ses données associées, réinitialisation de mot de passe (branchée sur `postfix` existant — sinon limiter la V1 à Google OAuth + invité pour éviter tout compte définitivement bloqué), et section « Mentions légales & Confidentialité » (RGPD) accessible hors partie.
  - Gérer la synchronisation hors-ligne différée (file locale rejouée au retour réseau) pour les favoris et les fins de partie locale `E03` des joueurs connectés.

### E03: Jeux arbitrés sur 1 téléphone (6 jeux phares)
- **Capacités :** `CAP-4`
- **Livraison :** Livre le mode « tout sur le téléphone » local sur 1 téléphone partagé (ou aide de table) pour les 6 jeux phares : **Kinito**, **Wizz Wazz Wouzz**, **Jeu des duels**, **Précho**, **Chiffou-doigts (et v2)** et **Finito**.
- **Résultat vérifiable :** La bande joue une manche complète de chacun des 6 jeux sans matériel physique (hors doigts pour Chiffou-doigts et parole pour Wizz Wazz Wouzz) sur un seul téléphone.
- **OKRs ciblés :** `OKR-1`, `OKR-2` — **Dépendances :** S'appuie sur le catalogue `E01` (et enregistre optionnellement les parties terminées dans l'historique `E02` avec file hors-ligne si présent).
- **À traiter dans cet épique :**
  - *Kinito* : gobelet caché/révélé sur téléphone partagé réutilisant le patron *hold-to-reveal* (`ST-5`) ; *Précho* : simulateur 2 capsules + 0/1/2 dés + état Précho ; *Chiffou-doigts* : lanceur de dé multiplicateur (d6 / d12 / 2d6) ; *Wizz Wazz Wouzz* : aide de table/suivi oral.
  - Joueurs locaux anonymes par défaut (zéro saisie obligatoire sur téléphone partagé, prénoms courts optionnels uniquement si le jeu suit un score par joueur).

### E04: Salon multijoueur QR code et Le 99
- **Capacités :** `CAP-5`
- **Livraison :** Livre la création de salon temps réel par QR code (rejoignable en invité ou avec compte, avec reconnexion automatique) et le premier jeu multi-téléphones à mains cachées : **Le 99**.
- **Résultat vérifiable :** Un hôte crée un salon **Le 99**, au moins 3 potes rejoignent en scannant le QR code (mélange d'invités et de joueurs connectés) et jouent une partie complète jusqu'à 99 sans fuite de carte privée ni blocage réseau.
- **OKRs ciblés :** `OKR-2`, `OKR-3` — **Dépendances :** S'appuie sur `E01` (et utilise les profils/historique `E02` si le joueur est connecté).
- **À traiter dans cet épique :**
  - Lever `OQ-3` et figer le tableau des règles canoniques du *99* avant implémentation : bornes de joueurs (`minPlayers = 2`, `maxPlayers = 10`, clôture si moins de 2 joueurs actifs), recyclage automatique de la défausse quand la pioche est vide, comportement de la `Dame` à 2 joueurs, plancher à `0`, règle de dépassement de `99` et choix de paramètre `+10`/`-10` sur le `Valet` intégré au geste de pose `H-6`.

## Décisions différées et risques

### Registre central des décisions différées et questions ouvertes

*(Unique source de suivi pour `OQ-1` à `OQ-5` sur l'ensemble des livrables ; les documents aval renvoient ici.)*

| ID | Décision / question ouverte | Statut | Propriétaire / épique | Échéance |
|---|---|---|---|---|
| **OQ-1 — Recettes de cocktails du Bar** | Fournir la liste des recettes maison à intégrer au Comptoir à tireuse. | Ouvert | Créateur (`E01`) | Avant démarrage de `E01` |
| **OQ-2 — Fiches Discord incomplètes** | Corriger le doublon d'étiquette *India* sur *Dutch* et confirmer la rédaction de *Le dealeur (Nico)* et *Pyramide de l'ivresse (bluff)*. | Ouvert | Créateur (`E01`) | Pendant `E01` |
| **OQ-3 — Calcul du score dans Le 99** | Afficher le total cumulé à l'écran ou le masquer / faire annoncer pour garder l'erreur de calcul, et valider les règles canoniques du *99*. | Ouvert | Créateur (`E04`) | Au cadrage de `E04` |
| **OQ-4 — Caricatures de la bande & droit à l'image** | Confirmer la charte IA unique (Taverne + avatars), recueillir l'accord écrit de droit à l'image de chaque ami caricaturé et valider l'usage public des pseudonymes `Souka / India / Nico`. | Ouvert | Créateur (`E01` / `E02` / V2) | Charte avant assets finaux `E01` ; accords écrits avant ouverture publique V2 |
| **OQ-5 — Plafond de coûts, hébergement & capacité publique** | **V1 résolue** (`0 €/mois` sur le serveur Netcup existant via Caddy — voir [arch-spine](../arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md#structure-initiale-et-exploitation)). **V2 publique ouverte :** fixer les seuils quantifiés de capacité sur le Netcup (max connexions WebSocket simultanées, quotas `cpus:` + `mem_limit`) et le critère de déclenchement d'une migration hors serveur partagé ou d'un adaptateur Redis Socket.IO. | Partiellement résolu (V1 close, V2 ouverte) | Architecte + Créateur | Avant passage public (V2) |

### Risques globaux
- **Couche temps réel en soirée :** latence et coupures 4G sur mobile → atténué en isolant le temps réel dans `E04` sur un seul jeu tour par tour (**Le 99**) avec reconnexion obligatoire (`INV-5`), relais hôte et limitation de capacité mémoire (`AD-5`, `AD-6`).
- **Facture serveur et contention hôte :** si le site gratuit perce auprès du grand public → atténué en restant entre amis en V1 (`0 €/mois` sur Netcup avec plafonds CPU/RAM/salons) et en fixant les seuils de bascule (`OQ-5`) avant toute ouverture publique.
- **Goulot de maintenance unique :** décalage entre nouveaux jeux inventés sur Discord et intégration manuelle → assumé en V1 (30 jeux déjà figés dans l'archive Discord ; ajout ultérieur ~1 h/jeu).
- **Cadre public & vie privée :** noms/prénoms civils dans les blagues Discord, droit à l'image et alcool → avertissement majeur conforme dès la V1 (`INV-6`), purge automatisée des noms civils (`INV-7`, `AD-8`) et accords de droit à l'image (`OQ-4`) avant ouverture publique.
