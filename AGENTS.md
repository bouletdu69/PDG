<!-- bmad:context -->
<!-- Vérifié le 2026-12-21 sur cfc790a. Géré par bmad-project-context ; les modifications à l'intérieur de ce bloc sont remplacées au refresh. Placez hors des balises tout ce que vous voulez préserver. -->

## cdi — La Taverne

Monorepo greenfield de la PWA mobile de jeux de soirée et cocktails maison *La Taverne* (Cats Drink Industries), déployée en monolithe modulaire TypeScript (React/Vite + Fastify/Better Auth/Socket.IO + PostgreSQL 18) sur un hôte Netcup partagé derrière Caddy (`https://cdi.bouletech.com`). Aucun code applicatif n'existe encore ; la planification normative vit dans `_bmad-output/` (sauf `_bmad-output/backup-discord-jeux.md`, local uniquement et hors Git).

## Politique

- Ne jamais pousser sur `main` ; créer une branche au nom simple et court, tester en direct en dev sur l'hôte, puis ouvrir une MR revue et testée par un autre agent avant merge et déploiement en prod.
- Ne jamais commiter ni exposer sur le web de token, secret, `.env`, liste noire `INV-7` ou `_bmad-output/backup-discord-jeux.md` ; versionner uniquement `.env.example` et valider l'environnement au démarrage via Zod.
- Appliquer le security by design : valider toute entrée HTTP et Socket.IO par schémas Zod partagés, limiter le débit sur les routes publiques et projeter uniquement la main privée du socket destinataire (`INV-4`), jamais celles des autres joueurs.
- Ne jamais déclarer `ports:` sur l'hôte dans Docker Compose (contournement UFW) ; raccorder uniquement `cdi-app` au réseau `caddy_net` et confiner `cdi-db` sur `cdi_internal` (`internal: true`).
- Ne jamais réutiliser les bases ni services des autres projets du Netcup (`supabase_db_GoonMap`, `rs-skinbot-db-1`, `pelican-db`) ; utiliser exclusivement la base dédiée `cdi-db`.
- Ne jamais redéployer ni redémarrer `cdi-app` en prod pendant une partie en cours (l'état des salons QR vit en mémoire et serait perdu) ; déployer uniquement hors partie.
- Limiter la documentation Git au `README.md` racine ; ne pas multiplier les fichiers de documentation annexes.

## Où trouver quoi

- Avant tout travail d'architecture, de stack, de déploiement Caddy/Docker ou de contrats : lire `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`.
- Avant toute décision de périmètre, d'invariants (`INV-1` à `INV-7`) ou de données métier : lire `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`.
- Avant de créer ou modifier l'UI, les tokens Tailwind, la microcopy ou les états limites (`ST-1` à `ST-5`) : lire `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md` et `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md` (qui prévalent sur tout prototype).
- Source brute des 30 jeux : `_bmad-output/backup-discord-jeux.md` (lecture seule locale, ne jamais commiter ni exposer les noms civils en mode public).

## Exécution et vérification

- Versions cibles déclarées : Node.js `26.x` (`node:26-alpine`), pnpm `12.x` via Corepack, PostgreSQL `18-alpine`, Vitest `5.1.x`, Docker Compose (`v5.5.0` sur l'hôte) — valider la compatibilité du squelette minimal en tâche 0 de `E01` avant de coder une fonctionnalité.
- TODO (greenfield — vérifier au premier `refresh` après création du squelette pnpm/Vite/Fastify) : documenter ici les commandes exactes de démarrage dev isolé, tests `Vitest` (dont `PUBLIC_RELEASE=true`), build multi-stage et déploiement prod si elles dérogent aux scripts standards.
- Après chaque modification, tester en direct sur la branche de la MR dans l'environnement dev local du serveur (sans impacter la prod `cdi.bouletech.com`) avant de soumettre la MR à la revue et au test d'un autre agent.

## Conventions hors standards

- Rédiger l'interface, les messages d'erreur, les conversations et la doc en français ; écrire le code, les routes, les fichiers et les tables SQL en anglais (`snake_case` SQL, `camelCase` TS, `PascalCase` composants).
- Dépendance unidirectionnelle stricte dans l'architecture cible : `apps/web` et `apps/server` dépendent de `packages/shared`, jamais l'inverse ; `apps/web` n'accède jamais directement à `cdi-db` et les modules serveur (`auth-profiles`, `rooms`) communiquent par interface interne sans requêter les tables d'un autre module.
- Accepter le mode `guest` sur tous les jeux locaux et salons QR (`INV-2`), en limitant l'authentification au tiroir Profil sur demande ; garder `E01`, `E03` et `E04` opérationnels même si `cdi-db` tombe et différer l'activation des mises à jour PWA hors partie via un bandeau discret (jamais de `skipWaiting`/reload en pleine partie).
- Ne jamais charger de polices CDN ni d'emojis système dans l'UI ; embarquer les `.woff2` locales et utiliser uniquement des icônes SVG `2.4px` avec les tokens de `DESIGN.md`.
- Exclure `/api/*` et `/socket.io/*` du `navigateFallback` Fastify et Service Worker, et activer `trustProxy: true` dans Fastify pour les cookies `Secure` et callbacks OAuth derrière Caddy.

<!-- /bmad:context -->

## Reprise rapide (mis à jour le 2026-12-24)

Cette section vit hors des balises `bmad:context` pour être conservée au refresh et donner immédiatement le contexte réel à toute IA arrivant dans le dépôt (ne jamais y mettre de secret, IP, port SSH, token ou nom civil — le dépôt Git est public).

### État actuel

- **V1 mergée sur `main`** (PR #3) : `E01` à `E04` complets (`https://cdi.bouletech.com`), `cdi-app` + `cdi-db` derrière Caddy, timer `systemd` `cdi-db-backup.timer` actif (backup quotidien `pg_dump` gzippé).
- **Ajouté depuis la V1, mergé sur `main` le 2026-12-25** (la prod `cdi-app` tourne sur le même code) :
  - PR #4 `feat-welcome-guide` → guide d'accueil 3 étapes (`WelcomeGuideDrawer`, clé `cdi_welcome_guide_seen_v2`) + fix viewport barre Android 3 boutons (`fixed inset-0` / `h-full` dans `AppShell.tsx` et `GameShell.tsx`, pas de `viewport-fit=cover`).
  - PR #5 `feat-feedback-box` → boîte à idées & bugs (`feedback_items`, migration `apps/server/drizzle/0001_add_feedback_items.sql`, routes `GET/POST/DELETE /api/feedback`) + dock du bas `Code QR` (remplace `QG`).
  - PR #6 `feat-dice-cards-play` → 18 jeux de dés, 52 cartes et tarot 78 cartes jouables sur 1 tel (`packages/shared/src/games/tabletop.ts` + `apps/web/src/features/tabletop/`), correctif Kinito (2 options : *Je crois · Faire mieux ou égal* / *Je ne crois pas · Soulever*), variante par défaut `souka`, règle combo *Purple*, retrait de *Le podeck*.
  - `feat-retours-maxime` (mergée sans PR) → retours de Maxime :
    - Jeux de cartes arbitrés par le téléphone (*Purple*, ex-*Plu ou moin*, slug `plu-ou-moin` gardé pour les favoris, *Autobus*, *Dealeur*, *Gay-guerre*, *Chevaux* avec mises, *Traversée du désert*, *Plus ou moins* cartes).
    - *Chiffou-doigts* fusionné en un seul jeu, *Plus ou moins* version dés supprimé, *Double face* arbitré (boutons Rouge et Noir sous la carte).
    - Le Bar : 14 cocktails avec affiche, ingrédients et doses (`doseCl` en cl, `dose` en texte libre) ; les fausses pubs n'affichent jamais les doses.
    - Fausses pubs plein écran (`features/ads/`) : toutes les 5 min de jeu, après 4 s sans toucher l'écran, désactivables, jamais dans *Le 99*.
    - Noms des joueurs (`features/players/`) : demandés à chaque ouverture de l'appli, bouton `Joueurs` sur l'accueil et en partie, stockés uniquement sur le téléphone. Le moteur écrit toujours « Joueur N », remplacé à l'affichage.
    - Décor : `taverne-scene.webp` montre la bande en caricatures et ses trois animaux. Le dépôt est public : ne jamais y écrire qui est qui. Les repères des boutons (`sceneProjection.ts`) évitent les visages.
    - *La fleure* : vraie fleur (`FlowerBoard.tsx`), arbitrée par le téléphone. Un joueur annonce les 7 cartes, l'appli compte ses gorgées bues et données, puis passe au suivant. As = 14, une égalité est ratée.
    - Tours et gorgées par joueur (`CardPlayers.tsx`, `state.players`) pour *La fleure*, *Purple*, *Dealeur* (As fort ou faible, choisi avant la première annonce), *Autobus*, *Traversée du désert* (une pyramide chacun) et *Plus ou moins* cartes. À l'*Autobus* et à *Purple* et à *Plus ou moins*, une erreur garde la main au même joueur. *Plus ou moins* cartes : une place en haut et une en bas de chaque carte centrale, « + » et « − » à chacune (`TabletopCard.side`).
    - *421*, *Jeu des dés* et *Jeu du dé* arbitrés (`games/dice-table.ts`, `DiceTableView.tsx`) : tours, duels, verdict nominatif et scores par joueur. En India et Nico, un 1 contre un 6 donne des shots à la place de l'écart. *Jeu du dé* : chrono affiché en India et Nico, démarré, mis en pause ou remis à zéro par la table.
    - *Ligne verte* (`games/green-line.ts`, `GreenLineView.tsx`) : un joueur annonce ses 10 cartes, puis le suivant en reçoit de nouvelles. La 4e carte et les 2 du milieu demandent le symbole.
    - *Le rato* se joue en salon QR, chacun sur son téléphone (`games/rato.ts`, `apps/server/src/modules/rato/`, `features/rato/`) : espace Socket.IO `/rato`, séparé du *99*. Codes de 5 caractères (4 pour *Le 99*) : c'est la longueur qui choisit le jeu sur `/room/:code` (`isRatoRoomCode`). L'état complet reste sur le serveur, `projectView` n'envoie à chacun que sa main, et les cartes posées seulement quand tout le monde a validé.
    - *Pyramide de l'ivresse* (`games/drunk-pyramid.ts`, `DrunkPyramidView.tsx`) : on se passe le téléphone, un duel attaque/défense secret par carte dévoilée ; l'appli gère bluff, désistement, gorgées et prochain attaquant.
    - Mise à jour de la PWA (`features/pwa/usePwaUpdate.ts`) : le nouveau service worker prend la main seul (`skipWaiting`, contrairement à `E01-REQ-14.1`), puis la page se recharge seule à l'ouverture tant que personne n'y a touché. Sinon, bandeau « Actualiser » hors partie. Jamais de rechargement pendant une partie ni un salon.
    - Pas encore arbitrés de bout en bout : *Wizz Wazz Wouzz* et *Chiffou-doigts* (oraux). *Dutch* a été supprimé.
    - Dés animés dans tous les jeux de dés (`local-games/diceRoll.ts`, `DiceTray.tsx`) : le résultat reste caché 850 ms, rien ne bouge si le téléphone réduit les animations.
    - Salle d'attente du *99* débloquée : ne pas rendre `<main>` `inert` avec `isGameActive`, qui est déjà vrai dans la salle d'attente.
- **Branche `feat-invite-stats`** (part de `main`) :
    - « Inviter » (`navigator.share`) dans la carte QR du *99* et du *rato* ; « Installer » sur l'accueil (`features/install/` : invite du navigateur sur Android, guide sur iPhone, masqué une fois installée).
    - « Moi » dans les joueurs (`players/playerNames.ts`) : seul le résultat du propriétaire du compte est envoyé (`result` = `won` / `lost`), jamais les noms ni les résultats des autres. Gagnants calculés dans `games/winners.ts` (le moins de gorgées bues, un shot = 5, un cul sec = 10 ; courses gagnées aux *Chevaux* ; gorgées distribuées au *rato*).
    - *Le 99* est archivé par le serveur à chaque manche (`roomManager.ts`), avec le résultat ; *Le rato* par le téléphone quand on quitte la table ou qu'elle se vide (`rato/ratoTally.ts`). « Mes stats » du profil : `GET /api/profile/stats`.
    - Migration `apps/server/drizzle/0002_add_session_result.sql` (colonne `result`, nullable), appliquée au démarrage du serveur : sauvegarder la base avant de déployer.
- **Catalogue actuel** : **24 jeux** (**22 jouables** sur téléphone : 6 `E03` + 14 `tabletop` + 2 Multi QR, *Le 99* et *Le rato* ; **2 fiches règles** orales : *Jeu du regard*, *Jeu de la culture G*). Le Bar (`CATALOG_RECIPES`) contient 14 cocktails avec leurs doses ; un ingrédient sans dose complète le verre, la préparation manque encore (`OQ-1`).
- **Suite** : repartir de `main` pour toute nouvelle branche (ne jamais pousser directement sur `main` sans accord explicite).
- **Revue en attente** : les derniers commits de PR #6 (tabletop, Kinito, feedback catalog) ont été mergés sans revue par un second agent (quota 429 lors du lancement).

### Architecture réelle du code

- `packages/shared` (`@cdi/shared`) :
  - Client-safe (zéro `zod`, zéro `node:fs`) : `./catalog`, `./games`, `./le99-engine`, `./le99-client`, `./profile-client`, `./session-client`, `./feedback-client`.
  - Serveur (avec Zod) : `./env`, `./errors`, `./telemetry`, `./profile`, `./session`, `./feedback`, `./le99`.
- `apps/server` (`@cdi/server`) : Fastify + Better Auth (Google OAuth + invité) + Socket.IO (*Le 99* et *Le rato*, projection privée `INV-4`) + Drizzle ORM (`apps/server/drizzle/`) + `POST /api/telemetry` + `GET/POST/DELETE /api/feedback`.
- `apps/web` (`@cdi/web`) : React 19 + Vite 8 + Tailwind 4 + `vite-plugin-pwa` (`registerType: 'prompt'`).

### Commandes vérifiées

- Build / types / tests : `pnpm build && pnpm typecheck && pnpm test` (dernière vérif : `317/317` tests — `@cdi/shared` 155, `@cdi/server` 48, `@cdi/web` 114).
- Valider Compose sans jamais fuiter `.env` : `docker compose config --quiet` (ne jamais lancer `docker compose config` sans `--quiet`).
- Avant tout redéploiement prod : vérifier qu'aucun salon Socket.IO n'est actif via `docker logs --since 10m cdi-app`, puis `docker compose up -d --build cdi-app` et contrôler `docker ps` + `https://cdi.bouletech.com/`.
- Note Docker : `node:26-alpine` n'embarque pas Corepack ; `docker/Dockerfile` installe `pnpm@12.30.1` via `npm install -g`.
- Vérifier les idées / bugs soumis par les amis : lire la table `feedback_items` dans `cdi-db` (via `docker exec cdi-db sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" ...'`).

### Décisions & préférences utilisateur à respecter

- Ne jamais mettre *Le 99* trop en avant dans l'UI ou le guide (« c'est un jeu comme un autre »).
- Conserver le fix viewport Android (`fixed inset-0` / `h-full` dans `AppShell.tsx` et `GameShell.tsx`).
- Le Bar ne contient que les cocktails : ne pas y mettre les noms des joueurs ni d'autres réglages.
- Ouvrir directement les fiches de jeux sur la variante `souka` quand elle existe.
- Kinito : uniquement 2 options après une annonce (*Je crois · Faire mieux ou égal* / *Je ne crois pas · Soulever*). Pas de bouton « annoncer mon vrai lancer » : le joueur choisit toujours un score. Un 51 se montre obligatoirement (sens inversé, le joueur d’avant repart de zéro, personne ne boit) et ne s’annonce jamais. Tenter le Kinito : isoler un 1, 2, 5 ou 6 et relancer l’autre dé sans que personne ne le voie ; ou, à tout moment de son tour (avant ou après avoir regardé), relancer les 2 dés à l’aveugle et annoncer obligatoirement un Kinito (21 ou 65). Dans les deux cas, si le suivant soulève un 51, le Kinito est annulé, tout le monde boit 1 gorgée et le sens change.
- Tables de cartes : « Mélanger » ne remélange que la pioche et la défausse ; seul « Tout recommencer » reprend le paquet entier.
- Zéro URL CDN, zéro emoji système (icônes SVG `24×24`, `strokeWidth={2.4}`), zéro `zod`/`node:fs` dans `apps/web`.
- Ne jamais commiter `.env`, `_bmad-output/backup-discord-jeux.md` ni la liste noire `INV-7`.

