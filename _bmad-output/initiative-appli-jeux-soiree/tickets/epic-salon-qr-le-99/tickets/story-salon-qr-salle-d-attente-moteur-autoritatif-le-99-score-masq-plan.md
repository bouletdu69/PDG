---
title: "Salon QR, salle d'attente, moteur autoritatif Le 99 (score masqué) et table à une main"
type: feature
ticket: '1'
created: '2026-12-22'
status: built
baseline_revision: '338041d15fb7fa526521a04e9efc750da1afdaafb9b786d44f18da2676ea9dde'
route: full
route_source: auto
risk: high
review: quick
review_source: pinned
lenses_ran: ['quick']
review_loop_iteration: 0
followup_review_recommended: true
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
warnings: []
deferred: []
---

<intent-contract>

## Intent

**Traces:** E04-REQ-01, E04-REQ-02, E04-REQ-03, E04-REQ-04, E04-REQ-05, E04-REQ-06, E04-REQ-07, E04-REQ-11, E04-REQ-13, INV-1, INV-2, INV-4, INV-6, OKR-2

**Problem:** Le lien profond `/room/:code` et la fiche *Le 99* ne mènent actuellement qu'à un écran d'attente statique sans serveur temps réel, sans moteur autoritatif ni table jouable à mains cachées.

**Approach:** Livrer les contrats partagés (`le99.ts`/`le99-client.ts`), le moteur pur *Le 99* (score cumulé masqué `OQ-3` + contestation `souka`/`india`/`nico`), le module serveur `rooms` (Socket.IO autoritatif en mémoire borné `AD-5`, rate-limit `AD-9`, projection `INV-4`, archivage `E02`) et l'UI `features/le99` (QR SVG pur TS sans CDN, salle d'attente, table `GameShell` + `HoldToReveal` `ST-5` + geste `H-6`).

## Boundaries & Constraints

**Always:**
- `INV-1` (gratuité totale), `INV-2` (accès invité sans compte), `INV-4` (aucune main privée ni carte d'autrui envoyée à un autre socket avant révélation), `INV-6` (portail `18+` conservant `/room/:code`).
- `OQ-3` : le total cumulé reste masqué côté client dans `room:state` et `lastMove` hors événement ponctuel `le99:score_contested`.
- Zéro `zod`, `node:fs`, CDN externe ou emoji système dans `apps/web` (icônes SVG `24×24`, `strokeWidth="2.4"`).
- Communication inter-modules serveur `rooms` ↔ `auth-profiles` exclusivement via `AuthProfilesInternalService` (zéro SQL croisé, zéro e-mail/PII diffusé à la table).
- Code salon sur `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (`4–6` car.), pseudo `2–16` car. trimés, enveloppe d'erreur `{ error: { code, message } }`.
- Rejeu/dégradation propre : `cdi-db` indisponible ne bloque jamais création/jeu de salon ni archivage best-effort.

**Never:**
- Ne pas implémenter ici la reconnexion auto `< 5 s`, le secours hôte `25 s`, le relais d'hôte temporisé ni l'expiration de grâce `120 s` (couverts par `ticket 4.2`).
- Ne pas modifier `_bmad-output/backup-discord-jeux.md` ni exposer de noms civils (`INV-7`).
- Ne pas ajouter `ports:` hôte Docker, ne pas modifier Caddy/`systemd`, ne pas pousser sur `main` ni sur le remote.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E04-REQ-01 | Création salon QR | Hôte crée avec `pseudo` + `difficulty` | Code `4–6` car. dans l'alphabet strict, QR SVG contrasté, salle d'attente | `RATE_LIMIT_EXCEEDED` si rafale |
| E04-REQ-02 | Homonymes invité/connecté | `Sam` puis `Sam` rejoignent | Pseudos `Sam` et `Sam 2`, profil lu via `auth-profiles` sans e-mail exposé | `INVALID_PSEUDO` si <2 ou >16 car. |
| E04-REQ-03 | Plafonds mémoire et états | 51e salon, 11e joueur, salon `in_progress`, inconnu, échéance `30 min`/`2 h` | Avertissement table `5 min` avant échéance, rejets terminaux | `ROOM_CAPACITY_REACHED`, `ROOM_FULL`, `ROOM_ALREADY_STARTED`, `ROOM_NOT_FOUND`, `ROOM_EXPIRED` |
| E04-REQ-04 | Confidentialité 4 sockets | Partie démarrée à 4 joueurs | Chaque socket reçoit uniquement sa main `le99:hand` (4 cartes) ; zéro fuite JSON brute | Rejet si action sur carte non possédée |
| E04-REQ-05 | Règles *Le 99* & score masqué | `Roi=70`, `Dame=sens`, `Valet=±10`, `As=1`, plancher `0`, `> 99` → `0`, `99` exact, pioche vide | Recyclage automatique défausse, total absent de `room:state`/`lastMove` | `JACK_CHOICE_REQUIRED` si Valet sans `±10` |
| E04-REQ-06 | Pose atomique `H-6`/`ST-5` | Double `le99:play_card` même `turnId`+`actionId` | 1re acceptée, 2e rejetée atomiquement ; pastille UI affiche uniquement la carte choisie (+ `±10`) | `DUPLICATE_ACTION` / `STALE_TURN` |
| E04-REQ-07 | Contestation du score | `le99:contest_score` (`souka`/`india`/`nico`) | Révélation ponctuelle `actualTotal` + pénalité selon variante (`souka`=3g, `india`/`nico`=dizaine) | Rate-limit si spam |
| E04-REQ-11 | Archivage `E02` | Fin de partie (`exact_99` / `finish`) avec connecté | `archiveFinishedSession` appelé avec `status: 'terminee'` (jamais `'abandonnee'`) | Erreur DB avalée sans bloquer |
| E04-REQ-13 | Télémétrie `OKR-2` | Démarrage de partie multi | `game_launch` émis avec `gameSlug: 'le-99'`, `mode: 'jouable_multi'` | Tampon offline standard |

</intent-contract>

## Code Map

- `packages/shared/package.json` -- Ajouter exports `./le99`, `./le99-client`, `./le99-engine`.
- `packages/shared/src/games/le99/` -- `types.ts`, `engine.ts`, `index.ts`, `engine.test.ts` (moteur pur sans Node ni Zod).
- `packages/shared/src/contracts/le99-client.ts` -- Constantes, codes d'erreur, types DTO client/serveur, validateurs client sans Zod.
- `packages/shared/src/contracts/le99.ts` -- Schémas Zod `.strict()` versionnés pour événements Socket.IO serveur.
- `apps/server/src/modules/auth-profiles/routes.ts` & `index.ts` -- Ajouter `getSessionUserFromCookieHeader` sur `AuthProfilesController` pour authentifier le handshake Socket.IO sans SQL croisé.
- `apps/server/src/modules/rooms/` -- `rateLimiter.ts`, `roomManager.ts`, `registerRoomsSocket.ts`, `index.ts`, `rooms.test.ts`.
- `apps/server/src/app.ts` & `index.ts` -- Monter `rooms` (Socket.IO sur `app.server`), fermeture propre dans `onClose`.
- `apps/web/src/features/le99/` -- `qrCodeSvg.ts`, `roomStorage.ts`, `roomClient.ts`, `roomStore.ts`, `Le99CardView.tsx`, `QrCodeCard.tsx`, `Le99LobbyView.tsx`, `Le99TableView.tsx`, `Le99RoomHost.tsx`, `le99.test.ts`.
- `apps/web/src/components/AppShell.tsx` -- Brancher `Le99RoomHost` sur `/room/:code`, CTA `Créer un salon QR` via slot `renderCta` sur fiche *Le 99*, accès `Rejoindre avec un code` depuis QG.
- `apps/web/src/lib/routeParser.ts` -- Conserver tel quel (test existant vérifie `/room/ab12`).

## Tasks & Acceptance

**Execution:**
- [x] `apps/web/package.json` & `apps/server/package.json` -- Installer `socket.io-client@^4.8.0` (prod web, dev server) -- Client temps réel PWA et tests multi-sockets réels.
- [x] `packages/shared/src/games/le99/` -- Implémenter types et moteur pur déterministe (`Roi=70`, `Dame=sens`, `Valet=±10`, `As=1`, plancher `0`, `>99→0`, `99` exact, recyclage défausse, contestation `souka`/`india`/`nico`) -- Source unique de vérité sans fuite.
- [x] `packages/shared/src/contracts/le99-client.ts`, `le99.ts`, `packages/shared/package.json` -- Définir contrats séparés client-safe/Zod et exposer les exports -- Zéro Zod dans le bundle web, validation stricte aux frontières WS.
- [x] `apps/server/src/modules/auth-profiles/` -- Exposer `getSessionUserFromCookieHeader` (via Better Auth `getSession`) -- Lecture propre de session au handshake Socket.IO.
- [x] `apps/server/src/modules/rooms/` -- Implémenter rate-limiter borné, `roomManager` autoritatif en mémoire (plafonds `AD-5`, homonymes, `turnId`/`actionId`, projection `INV-4`/`OQ-3`, avertissement `5 min`, archivage `E02` `terminee`, hooks propres pour `4.2`), et `registerRoomsSocket` -- Serveur temps réel *Le 99*.
- [x] `apps/server/src/app.ts` & `index.ts` -- Intégrer `rooms` et fermeture propre Socket.IO -- Disponible sur origine unique `/socket.io/`.
- [x] `apps/web/src/features/le99/` -- Implémenter générateur QR SVG pur TS, `roomStorage` (`room_token:{roomCode}`), `roomClient`, `roomStore`, vues salle d'attente et table `GameShell` + `HoldToReveal` `ST-5` + pastille carte unique `H-6` + contestation + télémétrie `game_launch` (`jouable_multi`) -- Expérience complète à une main prête pour `4.2`.
- [x] `apps/web/src/components/AppShell.tsx` & `Icons.tsx` -- Câbler création depuis Fiche *Le 99*, jonction code depuis QG, et montage `Le99RoomHost` sur `/room/:code` -- Parcours `UJ-2` bout en bout.
- [x] `packages/shared/src/games/le99/engine.test.ts`, `apps/server/src/modules/rooms/rooms.test.ts`, `apps/web/src/features/le99/le99.test.ts` -- Couvrir toute la matrice I/O, dont test sécurité `4` sockets inspectant le JSON brut (`INV-4`/`OQ-3`), plafonds, double pose et QR SVG -- Preuve mécanique des invariants.

**Acceptance Criteria:**
- E04-REQ-01: WHEN un hôte crée un salon *Le 99*, the system shall afficher un QR code SVG contrasté, un code `4–6` car. et la liste des joueurs en temps réel.
- E04-REQ-02: WHEN deux joueurs partagent le même pseudo, the system shall suffixer le second (`Sam 2`), lire le profil connecté sans e-mail exposé et limiter les rafales WS.
- E04-REQ-03: WHEN un plafond (`50` salons, `10` joueurs, `30 min`/`2 h`) ou état interdit (`in_progress`, inconnu) est atteint, the system shall émettre le code d'erreur terminal prévu et avertir la table `5 min` avant expiration.
- E04-REQ-04: WHEN 4 sockets jouent simultanément, the system shall ne transmettre à chaque socket que ses 4 cartes privées et zéro champ secret dans les trames JSON brutes.
- E04-REQ-05: WHEN un joueur joue une carte spéciale ou vide la pioche, the system shall arbitrer selon `backup-discord-jeux.md` en gardant le total cumulé masqué côté client.
- E04-REQ-06: WHEN un joueur joue à une main (`H-6`/`ST-5`) ou renvoie un `turnId`/`actionId` dupliqué, the system shall n'afficher que la carte sélectionnée en confirmation et rejeter atomiquement le doublon.
- E04-REQ-07: WHEN la table conteste le calcul, the system shall révéler ponctuellement le total exact et afficher la pénalité `souka`/`india`/`nico`.
- E04-REQ-11: WHEN une manche se termine avec un joueur connecté, the system shall appeler `archiveFinishedSession` avec `status: 'terminee'` sans bloquer si `cdi-db` est coupé.
- E04-REQ-13: WHEN le salon passe en jeu, the system shall enregistrer `game_launch` avec `mode: 'jouable_multi'`.

## Implementation Notes

- Moteur pur *Le 99* livré dans `packages/shared/src/games/le99/` sans dépendance Node ni Zod, avec `removePlayerFromRound` et `skipCurrentTurn` prêts pour `ticket 4.2`.
- Contrats strictement séparés : `le99-client.ts` (client-safe sans Zod) et `le99.ts` (schémas Zod `.strict()` serveur).
- Module `apps/server/src/modules/rooms/` borné en mémoire (`50` salons, `10` joueurs, `30 min` d'inactivité / `2 h` max + avertissement `5 min`), projection liste blanche sans fuite (`INV-4`, `OQ-3`), archivage `E02` best-effort `status: 'terminee'` via `AuthProfilesInternalService`, et champs de reconnexion déjà présents pour `4.2`.
- Suite à la revue indépendante (`quick`), `14` constats ont été corrigés (`2 high`, `8 medium`, `4 low`) : détachement atomique après validation + garde `socket.connected`, réinitialisation `Le99RoomHost` sur changement d'URL `/room/:code`, `resolveClientIp` proxy-aware, rate-limit résistant aux reconnexions socket, archivage `finish` sur `leaveRoom` + filtrage `playerOrder`, scoping `(kind, playerId, actionId)`, direction `-1` sur `removePlayerFromRound`, effacement `lastContested` au changement de `turnId`, sélection clavier compatible `ST-5` (`ArrowLeft`/`ArrowRight` + `1`–`4`), contraste cartes rouges `#A31927` (`> 6,3:1`), repli QR URL absolue, et audit JSON brut complet post-`PLAY_CARD`.
- Note continuité `ticket 4.2` : `roomStorage` (`room_token:{roomCode}`), `RoomPlayerRecord` (`reconnectToken`, `disconnectedAtMs`, `graceExpiresAtMs`, `turnStartedAtMs`, `hostTransferAtMs`) et `skipCurrentTurn` sont prêts pour la reconnexion `< 5 s`, le secours `25 s`, le relais hôte et la grâce `120 s`.

## Plan Change Log

## Review Triage Log

### 2026-12-22 — Review pass (quick)
- verdicts: 14 findings — high 2, medium 8, low 4, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` `registerRoomsSocket.ts` — éjection prématurée `detachSocketFromPreviousRoom` et absence de garde `socket.connected` après `await getProfileOnce()` — vérifier `socket.connected` après résolution profil et ne détacher l'ancien salon qu'après validation de création/jonction.
  - `[high]` `[patch]` `Le99RoomHost.tsx` — changement d'URL `/room/:code` ignoré quand `view.status === 'active'` — déconnecter l'ancien client et réinitialiser l'état vers `prompt` quand `roomCode !== null && view.roomState?.roomCode !== roomCode`.
  - `[medium]` `[patch]` `registerRoomsSocket.ts` — `resolveClientIp` lit le premier élément spoofable de `x-forwarded-for` — ne lire l'entrée la plus à droite de `x-forwarded-for` que si l'adresse directe est loopback/privée (proxy Caddy), sinon utiliser `socket.handshake.address`.
  - `[medium]` `[patch]` `registerRoomsSocket.ts` — clés rate-limit `socket.id` / `${clientIp}:${socket.id}` réinitialisables par reconnexion socket — borner les actions par `${roomCode}:${playerId}` + plafond IP secondaire (et `contest` par `${roomCode}:${playerId}` + IP).
  - `[medium]` `[patch]` `roomManager.ts` — `leaveRoom` ne déclenche pas `archiveFinishedRoundBestEffort(room, 'finish', currentMs)` quand la manche finit faute de joueurs — appeler l'archivage `'finish'`.
  - `[medium]` `[patch]` `roomManager.ts` & `Le99TableView.tsx` — joueurs déconnectés avant le démarrage inclus dans l'archivage `E02`, `playerCount` et la bande de table — baser l'archivage/`playerCount` et la bande `Le99TableView` (en jeu/fin) sur `playerOrder`.
  - `[medium]` `[patch]` `Le99TableView.tsx` — boutons clavier `kb-${card.id}` démontés par `onBlur` de `HoldToReveal` (`ST-5`) — supporter la sélection clavier pendant le maintien `Space`/`Enter` (`ArrowLeft`/`ArrowRight` + relâchement, ou touches `1`–`4`) sans relâcher `onBlur` sur `HoldToReveal`.
  - `[medium]` `[patch]` `Le99RoomHost.tsx` — bandeau `lastContested` persistant après les coups suivants (`OQ-3`) — effacer `lastContested` dès que `nextState.turnId !== prev.roomState.turnId`.
  - `[medium]` `[patch]` `packages/shared/src/games/le99/engine.ts` — `removePlayerFromRound` ignore `direction === -1` quand le joueur actif quitte — reculer d'un cran modulo `nextOrder.length` quand `direction === -1`.
  - `[medium]` `[patch]` `apps/server/src/modules/rooms/rooms.test.ts` — audit JSON brut partiel (avant `PLAY_CARD` uniquement, pas `SCORE_CONTESTED`/`EXPIRY_WARNING`/`ROOM_EXPIRED`) — écouter tous les événements serveur et ré-exécuter l'audit après `PLAY_CARD`.
  - `[low]` `[patch]` `Le99CardView.tsx` — contraste rouge `#C92434` sur `#F6EDE0` (`4.78:1 < 5.35:1`) — utiliser `#A31927` (`~6.4:1`) pour les cartes rouges.
  - `[low]` `[patch]` `QrCodeCard.tsx` — fallback QR code sur chemin relatif `/room/${roomCode}` — tenter d'abord l'origine + `/room/${encodeURIComponent(roomCode)}` avant le repli court.
  - `[low]` `[patch]` `roomManager.ts` — `processedActionIds` global au salon sans cloisonnement `playerId`/action — préfixer `${kind}:${playerId}:${actionId}`.
  - `[low]` `[patch]` `Le99TableView.tsx` — microcopy codée en dur `"Les 3 autres restent cachées"` + ternaire mort `found.rank === 'J' ? null : null` — rendre le compteur dynamique et simplifier en `setJackChoice(null)`.

### 2026-12-22 — Review pass (quick, followup_pass)
- verdicts: 11 findings — high 4, medium 5, low 2, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` `apps/server/src/modules/rooms/roomManager.ts` — `joinRoom` sur le même salon depuis le même socket déduplique le pseudo avant suppression et supprime le salon si le socket est seul occupant (référence détachée + `socketIndex` pendant) — remplacé en place quand `prevBinding.roomCode === room.roomCode`, capacité et `deduplicatePseudo` calculés sur `existingPlayers`, `hostPlayerId` conservé sans appeler `rooms.delete`.
  - `[high]` `[patch]` `apps/server/src/modules/rooms/registerRoomsSocket.ts` — après `await socket.join(...)`, `CREATE_ROOM` et `JOIN_ROOM` envoyaient `ack` et `ROOM_STATE` avec un instantané figé sans revérifier `socket.connected` — relit `roomManager.getPublicState(roomCode)` après `await socket.join` et abandonne si `!socket.connected || !latestState`.
  - `[high]` `[patch]` `apps/web/src/components/AppShell.tsx` & `apps/web/src/features/pwa/networkState.ts` — `shouldShowRoomOfflineScreen` démontait `<Le99RoomHost>` sur toute micro-coupure réseau même en partie active (`isGameActive === true`), perdant l'état local — ajouté `isGameActive?: boolean` optionnel à `shouldShowRoomOfflineScreen` et transmis depuis `AppShell`.
  - `[high]` `[patch]` `apps/web/src/features/le99/Le99CardView.tsx` & `apps/web/src/features/le99/Le99TableView.tsx` — `data-card-id` exposé sur le dos face cachée (`INV-4`) et `pendingCard` laissé face visible sur `blur`/`visibilitychange` (`ST-5`/`H-6`) — retiré `data-card-id` sur la branche `showBack` et ajouté des écouteurs `blur` et `visibilitychange` effaçant `pendingCard`/`jackChoice`.
  - `[medium]` `[patch]` `apps/web/src/features/le99/Le99RoomHost.tsx` & `apps/web/src/features/le99/roomClient.ts` — après `connect_error`, le socket mort restait en cache (`reconnection: false`) et `emitWithAck` attendait `8000 ms` avant de rejeter — `emitWithAck` échoue immédiatement sur `connect_error`/`disconnect` (nettoyage des écouteurs) et `onConnectError` appelle `teardownClient()` tant que la session n'est pas `active`.
  - `[medium]` `[patch]` `apps/web/src/features/le99/Le99RoomHost.tsx` — changement d'URL `/room/:code` ignoré pendant `view.status === 'connecting'` et `difficultyInput` non resynchronisé sur changement de `initialDifficulty` — réinitialisation et `teardownClient()` ajoutés pour `connecting`, garde `sessionGenRef` contre les acks obsolètes, et `useEffect` resynchronisant `difficultyInput` quand `roomCode === null`.
  - `[medium]` `[patch]` `apps/web/src/features/le99/Le99TableView.tsx` — sélection clavier `ArrowLeft`/`ArrowRight` dépourvue d'écouteur `keyup` sur `Space`/`Enter` pour valider `hoveredCardId` (`ST-5`/`H-6`) — ajouté `hoveredCardIdRef` et un écouteur `window` `keyup` validant la carte sur relâchement de `Space`/`Spacebar`/`Enter`.
  - `[medium]` `[patch]` `apps/web/src/features/le99/Le99LobbyView.tsx` — joueurs `!isConnected` affichés sans indicateur visuel dans la salle d'attente — ajouté le badge `Déconnecté`, opacité atténuée et compteur `connectedCount/players.length` (note : les timers actifs `25 s`/`120 s` évitant le soft-lock si l'hôte se déconnecte restent hors périmètre `4.1`, couverts par `ticket 4.2`).
  - `[medium]` `[patch]` `apps/server/src/modules/rooms/roomManager.ts` & `packages/shared/src/games/le99/engine.ts` — `contestScore` autorisé avant la 1re carte (`lastMove === null`) et `computeContestPenalty(0, 'india'|'nico')` renvoyait `1` gorgée — rejet `GAME_NOT_PLAYING` si `!room.engine.lastMove` et retour `penaltySips: 0` quand `safeTotal === 0` (`safeTotal >= 1` inchangé).
  - `[low]` `[patch]` `apps/web/src/features/le99/Le99TableView.tsx` & `apps/web/src/components/GameShell.tsx` — `"Retour à la Taverne"` en fin de manche appelait `onExit()` directement, laissant `__cdiGameShellGuard` dans l'historique — ajouté render-prop optionnel `children: (ctx: { exitImmediately }) => ReactNode` sur `GameShell` et branché le bouton de fin dessus.
  - `[low]` `[patch]` `apps/web/src/features/le99/Le99RoomHost.tsx` — `lastContested` persistait lors d'une transition directe `playing` → `finished` causée par le départ d'un joueur non actif (`turnId` inchangé) — ajouté `(nextState.phase === 'finished' && prev.roomState?.phase === 'playing')` à `shouldClearContest`.

## Design Notes

- **QR Code local pur TS (`qrCodeSvg.ts`)** : encode en byte mode Model 2 (versions `1–4`, correction d'erreur `M`, jusqu'à `62` octets, masque optimal) avec quiet zone `4` modules, zéro dépendance npm externe ni CDN.
- **Projection allow-list (`INV-4`/`OQ-3`)** : `projectPublicState` construit un objet littéral sans spread pour empêcher toute fuite accidentelle de `currentTotal`, `hands`, `userId`, `email` ou `reconnectToken`. `lastMove.message` décrit uniquement l'effet public (`"Roi posé : 70"`, `"Dame : changement de sens"`, `"Valet : +10"`, `"99 atteint !"`), jamais le total numérique hors contestation.
- **Préparation `4.2`** : `roomManager` porte déjà `reconnectToken`, `isConnected`, `disconnectedAt`, `turnStartedAt`, `graceExpiresAt`, `hostTransferAt` et des helpers internes ; `roomStorage` isole `room_token:{roomCode}` via `safeStorage`. En `4.1`, un départ volontaire d'hôte transfère immédiatement le rôle au plus ancien joueur connecté.
- **Règles `Dame` et `99`** : `Dame` inverse le sens sans modifier le total (à `2` joueurs, même joueur rejoue). `> 99` remet `currentTotal = 0` et la partie continue. `=== 99` termine la manche (`phase = 'finished'`), archive `terminee` pour les connectés et propose « Rejouer » (hôte).

## Verification

**Commands:**
- `pnpm build` -- expected: compilation `shared`, `server` et `web` sans erreur ; bundle `apps/web/dist` sans `zod`, `node:fs` ni URL CDN.
- `pnpm typecheck` -- expected: 0 erreur TypeScript sur les 3 paquets.
- `pnpm test` -- expected: tous les tests `Vitest` verts, dont moteur *Le 99*, plafonds `AD-5`, double pose `turnId`/`actionId`, homonymes, contestation, archivage `E02` et audit sécurité JSON brut `4` sockets (`INV-4`/`OQ-3`).

**Manual checks (if no CLI):**
- Test live Socket.IO local : démarrer `apps/server/dist/index.js` (via `buildApp` sur `127.0.0.1` port éphémère), créer un salon hôte + joindre 2 invités, démarrer, jouer un coup `Valet ±10`, vérifier l'absence de fuite dans les trames reçues, puis arrêter proprement le serveur.

## Auto Run Result

- Status: built
- Summary: Implémentation complète du salon QR temps réel et du jeu *Le 99* à mains cachées (`INV-4`) et score cumulé masqué (`OQ-3`), avec moteur pur partagé, contrats client/serveur séparés, serveur Socket.IO autoritatif borné (`AD-5`, `AD-9`), archivage `E02` (`terminee`), télémétrie `game_launch` (`jouable_multi`), QR SVG pur TS sans CDN et table plein écran `GameShell` + `HoldToReveal` (`ST-5`) + geste à une main (`H-6`).
- Files changed:
  - `packages/shared/package.json` -- exports `./le99`, `./le99-client`, `./le99-engine`.
  - `packages/shared/src/games/le99/{types.ts,engine.ts,index.ts,engine.test.ts}` -- moteur pur *Le 99* et tests unitaires (`10/10`).
  - `packages/shared/src/contracts/{le99-client.ts,le99.ts}` -- contrats client-safe sans Zod et schémas Zod `.strict()` serveur.
  - `apps/server/package.json`, `apps/web/package.json`, `pnpm-lock.yaml` -- ajout `socket.io-client@^4.8.0`.
  - `apps/server/src/modules/auth-profiles/{routes.ts,index.ts}` -- ajout optionnel de `getSessionUserFromCookieHeader`.
  - `apps/server/src/modules/rooms/{rateLimiter.ts,roomManager.ts,registerRoomsSocket.ts,index.ts,rooms.test.ts}` -- module autoritatif temps réel, rate-limiting, archivage `E02` et audit sécurité `4` sockets (`5/5`).
  - `apps/server/src/{app.ts,index.ts}` -- montage Socket.IO sur `/socket.io` et arrêt propre.
  - `apps/web/src/components/{AppShell.tsx,Icons.tsx}`, `apps/web/src/features/catalog/GameDetailView.tsx` -- CTA création salon QR, accès code depuis QG, icônes SVG `2.4px` et montage stable `Le99RoomHost`.
  - `apps/web/src/features/le99/{qrCodeSvg.ts,roomStorage.ts,roomClient.ts,roomStore.ts,Le99CardView.tsx,QrCodeCard.tsx,Le99LobbyView.tsx,Le99TableView.tsx,Le99RoomHost.tsx,le99.test.ts}` -- QR SVG pur TS, client/store/storage, salle d'attente, table `H-6`/`ST-5` et tests (`5/5`).
- Review findings breakdown:
  - Pass `quick` (1re passe) : `14` constats — `2 high`, `8 medium`, `4 low`, `0 false`, `0 maybe-false` (`14` patchés).
  - Pass `quick` (suivi `followup_pass`) : `11` constats — `4 high`, `5 medium`, `2 low`, `0 false`, `0 maybe-false` (`11` patchés, `0` différés, `0` rejetés).
- Follow-up review recommendation: `true` (`4 high`, `5 medium`, `2 low` patchés sur la passe de suivi). Risques non re-inspectés : enchaînement réel de `room:join` concurrents pendant `await socket.join`, comportement `blur`/`visibilitychange` et sélection clavier `ArrowLeft`/`ArrowRight` + relâchement `Space`/`Enter` sur navigateur mobile réel, et continuité réseau d'une partie active lors d'une coupure 4G transitoire (`ticket 4.2`).
- Verification performed:
  - `pnpm build` : OK (`shared`, `server`, `web`, pré-cache PWA `25 entries`).
  - `pnpm typecheck` : OK (`0` erreur TypeScript sur les 3 paquets).
  - `pnpm test` : OK — `@cdi/shared` `68/68`, `@cdi/server` `31/31`, `@cdi/web` `67/67`.
  - Audit bundle `apps/web/dist` : `BUNDLE_CLEAN` (zéro `zod`, `node:fs` ni URL CDN).
- Residual risks:
  - Les mécanismes `4.2` (reconnexion auto `< 5 s`, secours hôte `25 s`, relais hôte temporisé, grâce `120 s` et télémétrie `OKR-3`) sont volontairement différés au `ticket 4.2` (inclut le cas où l'hôte quitte le salon d'attente via le dock `QG` sans cliquer « Quitter »).
  - Chunk JS principal Vite `556.43 kB` (`150.70 kB` gzip) : avertissement taille non bloquant.
  - Validation optique caméra mobile et geste tactile `H-6` sur smartphone réel à exécuter en dev avant merge prod.
