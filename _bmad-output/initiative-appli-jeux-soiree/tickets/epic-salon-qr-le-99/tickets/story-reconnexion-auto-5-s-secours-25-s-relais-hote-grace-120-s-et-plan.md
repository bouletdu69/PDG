---
title: "Reconnexion auto < 5 s, secours 25 s, relais hôte, grâce 120 s et télémétrie OKR-3"
type: feature
ticket: '2'
created: '2026-12-22'
status: built
baseline_revision: '9aee2844e1f826fc7ff6d73d40d5774eb5e24609754df576b88540801e862031'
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

**Traces:** E04-REQ-08, E04-REQ-09, E04-REQ-10, E04-REQ-12, INV-1, INV-2, INV-4, INV-5, OKR-2, OKR-3

**Problem:** Sur la table *Le 99* livrée en `4.1`, une coupure réseau fige la session sans reconnexion automatique par `room_token:{roomCode}`, sans secours hôte à `25 s` du tour, sans relais d'hôte automatique après absence, sans expiration de grâce `120 s` ni journalisation `room_reconnect`/`room_finish` (`OKR-3`).

**Approach:** Étendre les contrats `le99-client.ts`/`le99.ts`, ajouter la machine à états de résilience temps réel et l'horloge injectable (`sweepLifecycle`) dans `roomManager.ts`, câbler reconnexion multi-onglets / `host_skip` / `host_kick` / télémétrie JSONL (`telemetryStore`) dans `registerRoomsSocket.ts` et `app.ts`, puis intégrer dans `apps/web/src/features/le99/` le re-masquage immédiat (`< 100 ms`), la reconnexion auto `< 5 s` (bouton manuel `> 5 s`), les bandeaux `ST-4` canoniques et les contrôles de secours hôte.

## Boundaries & Constraints

**Always:**
- `INV-1` (gratuité totale), `INV-2` (invité sans compte), `INV-4` (aucune main privée ni jeton/e-mail exposé à un autre socket avant révélation), `INV-5` (conservation main et tour `120 s`, relais hôte auto).
- Zéro `zod`, `node:fs`, CDN externe ou emoji système dans `apps/web` (icônes SVG `24×24`, `strokeWidth="2.4"`).
- Communication serveur `rooms` ↔ `auth-profiles` exclusivement via `AuthProfilesInternalService` (zéro SQL croisé).
- Un joueur déconnecté **hors de son tour** n'est pas retiré avant `120 s` ; le timer de secours `25 s` démarre uniquement à l'arrivée du tour (`Math.max(disconnectedAtMs, turnStartedAtMs)`).
- Relais d'hôte automatique au plus ancien joueur connecté (`joinedAtMs` ascendant) en salle d'attente **et** en partie : immédiat sur départ volontaire, après `25 s` sur déconnexion.
- À `t = 120 s` sans retour ni action hôte : retrait automatique, remise des `4` cartes sous la pioche, rejet terminal `SESSION_EXPIRED` si reconnexion tardive, clôture automatique si `< 2` joueurs actifs restent.
- Microcopy canonique `EXPERIENCE.md` (`ST-4`) : « Connexion perdue — Reconnexion en cours… Ta main reste au chaud. », « Réessayer maintenant », « `{pseudo}` se reconnecte… Sa main reste au chaud. », « Passer son tour », « Retirer du salon ».

**Never:**
- Ne pas toucher Caddy/`systemd`, ne pas ajouter `ports:` hôte Docker, ne pas commiter `.env`, ne pas pousser sur le remote ni sur `main`.
- Ne jamais afficher le total cumulé masqué (`OQ-3`) hors événement ponctuel `le99:score_contested`.
- Ne jamais laisser un ancien socket expulsé (2e onglet) déclencher `handleSocketDisconnect` sur la nouvelle session du joueur ni supprimer le jeton `localStorage` du nouvel onglet.

## I/O & Edge-Case Matrix

| ID | Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----|----------|--------------|---------------------------|----------------|
| E04-REQ-08 | Reconnexion auto `< 5 s` | Coupure WS joueur actif → reconnexion à `t = 2 s` avec `room_token:{roomCode}` | Cartes re-masquées `< 100 ms`, `pendingCard`/`jackChoice` effacés, bandeau joueur & table, récupération main + tour sans scan QR, retour en ligne affiché `2 s` | Si `> 5 s`, bouton manuel « Réessayer maintenant » |
| E04-REQ-08 | Multi-onglets / double socket | Joueur déjà connecté, 2e socket émet `room:reconnect` avec même jeton valide | Ancien socket reçoit `room:session_evicted` (`multi_tab`) et est déconnecté proprement ; nouveau socket reçoit état + main privée sans perte ni fuite `INV-4` | Ancien `disconnect` ignoré |
| E04-REQ-09 | Secours `25 s` à son tour vs hors tour | Joueur A déconnecté à son tour (`t = 25 s`) vs joueur B déconnecté hors tour (`t = 25 s`) | `hostRescueReady=true` pour A à `25 s` (boutons « Passer son tour » / « Retirer du salon ») ; `hostRescueReady=false` pour B avant son tour / `120 s` | `HOST_RESCUE_NOT_READY` si action prématurée |
| E04-REQ-09 | Relais hôte (lobby et partie) | Hôte déconnecte (`t = 25 s`) ou quitte volontairement (`t = 0`) | Transfert au plus ancien joueur connecté + événement `room:host_transferred` à la table | Aucun blocage si 0 autre joueur connecté |
| E04-REQ-10 | Grâce `120 s` & `< 2` joueurs | Joueur absent jusqu'à `t = 120 s` puis tente `room:reconnect` | Retrait auto, `4` cartes remises sous la pioche (`deckCount +4`), clôture auto (`finished`) si `< 2` restants | `SESSION_EXPIRED` terminal + purge token |
| E04-REQ-12 | Télémétrie `OKR-3` | Reconnexion réussie/échouée et fin de manche (`exact_99`, `leave`, `host_kick`, grâce `120 s`) | `room_reconnect` et `room_finish` validés par `telemetryEventSchema` et écrits via `telemetryStore` | Erreur écriture avalée sans bloquer |

</intent-contract>

## Code Map

- `packages/shared/src/contracts/le99-client.ts` -- Ajouter événements (`RECONNECT`, `HOST_SKIP`, `HOST_KICK`, `PLAYER_RECONNECTED`, `HOST_TRANSFERRED`, `SESSION_EVICTED`), code `HOST_RESCUE_NOT_READY`, champs publics de présence/secours sur `Le99PublicPlayer`, types DTO.
- `packages/shared/src/contracts/le99.ts` -- Ajouter schémas Zod `.strict()` pour `room:reconnect`, `room:host_skip`, `room:host_kick`.
- `apps/server/src/modules/rooms/roomManager.ts` -- Ajouter `reconnectPlayer`, `hostSkipPlayer`, `hostKickPlayer`, `sweepLifecycle`, `expiredTokens`, `roundInitialPlayerCount`, `lastFinishedTelemetryRound`, `hostRescueNotifiedTurnId` et callbacks `onHostTransferred`/`onPlayerReconnected`/`onRescueStateChanged`/`onPlayerGraceExpired`/`onRoomFinish`/`onRoomReconnect`.
- `apps/server/src/modules/rooms/registerRoomsSocket.ts` -- Câbler `room:reconnect`, `room:host_skip`, `room:host_kick`, expulsion propre ancien socket multi-onglets, ticker `lifecycleIntervalMs`, émission `room_reconnect`/`room_finish` via `TelemetryStore` validés par Zod.
- `apps/server/src/app.ts` -- Passer `telemetryStore` à `registerRoomsSocket`.
- `apps/web/src/features/le99/roomClient.ts` -- Exposer `reconnectRoom`, `hostSkip`, `hostKick` et handlers `onPlayerReconnected`, `onHostTransferred`, `onSessionEvicted`.
- `apps/web/src/features/le99/roomStore.ts` -- Ajouter `connectionStatus`, `showManualRetry`, `statusToast`, `hostTransferNotice`, `case 'SESSION_EXPIRED'` dans `mapTerminalError`.
- `apps/web/src/features/le99/Le99RoomHost.tsx` -- Verrou `acquireActiveGameLock` tant que session active/reconnexion, auto-reconnexion `< 5 s` via `room_token:{roomCode}` au montage et sur coupure/`offline`/`online`, bouton manuel `> 5 s`, purge jeton en fin de partie/retrait/`SESSION_EXPIRED`, toasts `2 s` retour en ligne.
- `apps/web/src/features/le99/Le99TableView.tsx` & `Le99LobbyView.tsx` -- Bandeaux `ST-4`, `forceHidden` + purge `pendingCard`/`jackChoice` sur coupure, boutons hôte « Passer son tour » / « Retirer du salon », badges déconnecté et notification relais hôte.
- `apps/server/src/modules/rooms/rooms-resilience.test.ts` & `apps/web/src/features/le99/le99.test.ts` -- Tests horloge simulée et logique client `ST-4`/`INV-4`/`INV-5`/`OKR-3`.

## Tasks & Acceptance

**Execution:**
- [x] `packages/shared/src/contracts/le99-client.ts`, `packages/shared/src/contracts/le99.ts` -- Ajouter événements, erreurs, types de reconnexion/secours/relais/expulsion et schémas Zod `.strict()` -- Contrats partagés client-safe/serveur stricts.
- [x] `apps/server/src/modules/rooms/roomManager.ts` -- Implémenter `reconnectPlayer` (multi-onglets, `timingSafeEqual`, conservation main/tour), `hostSkipPlayer` / `hostKickPlayer` (atomiques `turnId`/`actionId`, garde `25 s` au tour), `sweepLifecycle` (relais hôte `25 s` lobby+partie, notification secours `25 s`, expiration grâce `120 s` + remise 4 cartes + clôture `< 2` + `expiredTokens`), et callbacks télémétrie `OKR-3` (`roundInitialPlayerCount` pour `playerCount` `2..10`) -- Machine à états autoritative complète `INV-5`.
- [x] `apps/server/src/modules/rooms/registerRoomsSocket.ts`, `apps/server/src/app.ts` -- Câbler événements Socket.IO, expulsion propre de l'ancien socket (sans `disconnect` fantôme), garde post-`await socket.join` sur `socketIndex`, ticker `sweepLifecycle` et écriture JSONL `room_reconnect`/`room_finish` via `telemetryStore` -- Intégration serveur sécurisée.
- [x] `apps/web/src/features/le99/roomClient.ts`, `roomStore.ts` -- Ajouter méthodes client, handlers d'événements `4.2`, état reconnexion/bannières et mapping `SESSION_EXPIRED` -- Couche client complète sans Zod.
- [x] `apps/web/src/features/le99/Le99RoomHost.tsx`, `Le99TableView.tsx`, `Le99LobbyView.tsx` -- Implémenter reconnexion auto `< 5 s` (au montage si `room_token` présent + sur coupure/`offline`), bouton manuel `> 5 s`, verrou `acquireActiveGameLock` (lobby + partie), re-masquage `< 100 ms` + purge `pendingCard`/`jackChoice`, bandeaux table `ST-4` + retour en ligne `2 s`, relais hôte et contrôles « Passer son tour » / « Retirer du salon » -- UX `ST-4`/`ST-5`/`H-4` complète.
- [x] `apps/server/src/modules/rooms/rooms-resilience.test.ts`, `apps/web/src/features/le99/le99.test.ts` -- Couvrir toute la matrice I/O avec horloge simulée (`vi.useFakeTimers()` / `now` injectable) : reconnexion `< 5 s` / `> 5 s`, multi-onglets sans fuite `INV-4`, secours `25 s` à son tour vs hors tour, relais hôte lobby+partie (coupure `25 s` + départ volontaire), grâce `120 s` + 4 cartes + `SESSION_EXPIRED`, clôture `< 2`, et validation Zod `room_reconnect`/`room_finish` -- Preuve mécanique des invariants.

**Acceptance Criteria:**
- E04-REQ-08: WHEN la connexion temps réel coupe, the system shall re-masquer immédiatement les cartes privées (`< 100 ms`), afficher le bandeau canonique joueur/table et se reconnecter via `room_token:{roomCode}` sans nouveau scan QR (bouton manuel « Réessayer maintenant » après `5 s`).
- E04-REQ-09: WHEN un joueur actif reste absent `25 s` à son tour (et jamais hors tour), the system shall ouvrir « Passer son tour » et « Retirer du salon » chez l'hôte ; WHEN l'hôte coupe (`25 s`) ou quitte volontairement (lobby ou partie), the system shall transférer automatiquement le rôle d'hôte avec notification table.
- E04-REQ-10: WHEN un joueur absent atteint `120 s`, the system shall le retirer, remettre ses `4` cartes sous la pioche, clôturer automatiquement la manche si `< 2` joueurs actifs restent et répondre `SESSION_EXPIRED` à toute reconnexion tardive.
- E04-REQ-12: WHEN une reconnexion ou une fin de salon survient, the system shall journaliser `room_reconnect` et `room_finish` validés par `telemetryEventSchema` dans `telemetryStore`.

## Implementation Notes

- Résilience temps réel `ticket 4.2` livrée sur le socle `4.1` sans dépendance externe ajoutée : reconnexion `room_token:{roomCode}` par comparaison `timingSafeEqual` (hashes SHA-256 pour `expiredTokens` et rate-limit par jeton), `sweepLifecycle()` déterministe (`hostTransferDelayMs = 25 s`, `hostRescueDelayMs = 25 s` au tour, `reconnectGraceMs = 120 s`), expulsion multi-onglets propre, télémétrie serveur `OKR-3` (`room_reconnect`/`room_finish`) écrite en JSONL via `telemetryStore` et UI `ST-4`/`ST-5`/`H-4` complète.
- Code `TRANSPORT_ERROR` ajouté dans `LE99_ERROR_CODES` (client-only dans `emitWithAck`) afin de distinguer pannes transport/timeout des rejets Zod serveur `INVALID_PAYLOAD`.
- `shouldClearRoomTokenOnFinished` vérifie `state.players.length < state.minPlayers` (au lieu de `connectedCount`) pour préserver la reconnexion sur `finished` pendant la grâce `120 s` d'un adversaire.

## Plan Change Log

## Review Triage Log

### 2026-12-22 — Review pass (quick)
- verdicts: 14 findings — high 6, medium 5, low 3, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` `roomManager.ts` (leaveRoom/sweepLifecycle) — réinitialisation inconditionnelle de `hostRescueNotifiedTurnId` et `markActiveTurnStarted` quand un joueur hors tour part ou expire — capture `prevTurnPlayerId`/`prevTurnId` avant `removePlayerFromRound` et ne réinitialise que si le tour ou le joueur actif change.
  - `[high]` `[patch]` `roomManager.ts` (leaveRoom/sweepLifecycle) — `onHostTransferred` émis avant `removePlayerFromRound` et `room.phase = 'finished'`, diffusant un `room:state` transitoire incohérent — diffère `onHostTransferred` après retrait, transition `finished`, archivage et télémétrie.
  - `[high]` `[patch]` `registerRoomsSocket.ts` (RECONNECT) — expulsion multi-onglets après `await socket.join` laissant `oldSocket` orphelin si `tab2` avorte — émet `SESSION_EVICTED` (`multi_tab`), `oldSocket.leave(roomCode)` et `oldSocket.disconnect(true)` immédiatement après `reconnectPlayer` avant `await socket.join`.
  - `[high]` `[patch]` `registerRoomsSocket.ts` / `roomManager.ts` (RECONNECT) — `result.data.hand` figé avant `await socket.join` (potentiellement obsolète si `restartGame` concurrent) — ajoute `getPrivateHand(roomCode, playerId)` relu avec `latestState` après `await socket.join`.
  - `[high]` `[patch]` `Le99RoomHost.tsx` (effet `roomCode`) — refs de reconnexion non réinitialisées au changement de salon ou retour création — ajoute `resetSessionRefs()` appelé sur les branches de reset.
  - `[high]` `[patch]` `Le99RoomHost.tsx` (`attemptReconnect` / `handleManualRetry`) — bouton « Réessayer maintenant » inopérant pendant une tentative en vol (`8 s` timeout) — `immediate = true` annule la tentative en vol via `teardownClient()`, réinitialise les compteurs/flags et relance aussitôt ; reset post-`await` gardé par `sessionGenRef.current === requestGen`.
  - `[medium]` `[patch]` `roomManager.ts` (`reconnectPlayer`) — pollution `OKR-3` (`room_reconnect`) et faux toast `onPlayerReconnected` sur reprise multi-onglets (`disconnectedAtMs === null`) ou sondes inconnues/aléatoires — n'émet `success: true` / `onPlayerReconnected` que si `wasDisconnected` et `success: false` que pour les jetons présents dans `room.expiredTokens`.
  - `[medium]` `[patch]` `registerRoomsSocket.ts` (RECONNECT) — rate-limit `25/min` par IP partagé avec `joinLimit` risquant de bloquer `< 5 s` sur Wi-Fi NAT — ajoute `reconnectIpRateLimit` (`120/min`) + limite par préfixe SHA-256 de jeton (`10/30 s`).
  - `[medium]` `[patch]` `roomClient.ts` / `le99-client.ts` / `Le99RoomHost.tsx` — réutilisation de `INVALID_PAYLOAD` pour les erreurs transport causant une boucle infinie sur rejet Zod serveur — ajoute `TRANSPORT_ERROR` côté client et traite `INVALID_PAYLOAD` serveur comme terminal en reconnexion.
  - `[medium]` `[patch]` `Le99RoomHost.tsx` / `roomClient.ts` (`handleLeaveAndExit`) — attente de `8 s` lors de la sortie hors ligne (`reconnection: false`) — expose `isConnected()` sur `Le99RoomClient`, n'attend `leaveRoom` que si connecté avec timeout `1500 ms`.
  - `[medium]` `[patch]` `Le99TableView.tsx` (ligne 599) — `pendingCard` visible pendant une frame après coupure avant l'effet — ajoute `&& !isConnectionLost` sur la branche de confirmation.
  - `[low]` `[patch]` `roomManager.ts` (`setDifficulty`) — utilisation de `Date.now()` au lieu de l'horloge injectable — passe `currentMs` à `touchActivity` et `projectState`.
  - `[low]` `[patch]` `roomStore.ts` (`shouldClearRoomTokenOnFinished`) — purge prématurée du jeton du joueur restant lors d'une coupure transitoire de l'adversaire — vérifie `state.players.length < state.minPlayers`.
  - `[low]` `[patch]` `rooms-resilience.test.ts` — assertions de secours `25 s` conditionnelles sous un `if` — remplace le `if` par `expect(...)` inconditionnels et ajoute des tests pour départ hors tour, cohérence `onHostTransferred`, non-pollution `room_reconnect` et `shouldClearRoomTokenOnFinished`.

### 2026-12-22 — Follow-up review pass (quick)
- verdicts: 10 findings — high 4, medium 4, low 2, false 0, maybe-false 0
- findings:
  - `[high]` `[patch]` `registerRoomsSocket.ts` / `roomManager.ts` (RECONNECT même salon) — `emitLeaveBroadcast` appelait `socket.leave(R)` sans ignorer le salon cible et `previousLeave.handsBySocket` était projeté avant rattachement du nouveau socket — ajoute `skipSocketLeaveRoomCode` sur `emitLeaveBroadcast` (utilisé sur `CREATE_ROOM`, `JOIN_ROOM`, `RECONNECT`) et rafraîchit `previousLeave` après liaison du nouveau socket dans `reconnectPlayer`.
  - `[high]` `[patch]` `registerRoomsSocket.ts` / `roomManager.ts` (`RECONNECT` avant `await socket.join`) — validation/expulsion/`room_reconnect`/`onPlayerReconnected`/reset de grâce exécutés avant `await socket.join` — ajoute `canReconnect` en lecture seule avant `await socket.join`, vérifie `socket.connected` après jointure puis exécute `reconnectPlayer`, expulsion `oldSocket`, `ack`, `HAND` et `ROOM_STATE` de façon synchrone.
  - `[high]` `[patch]` `Le99RoomHost.tsx` (effet `roomCode`) — la branche de repli (`prompt`/`terminal_error`) ne coupait ni `teardownClient()` ni `launchedRoundRef`/`busy`, et `clearFeedbackTimers()` manquait sur toutes les branches — ajoute `clearFeedbackTimers()` partout et `teardownClient()`/`launchedRoundRef.current = 0`/`setBusy(false)` + purge `statusToast`/`hostTransferNotice` sur la branche de repli.
  - `[high]` `[patch]` `Le99RoomHost.tsx` (`handleSubmitEntry`) — soumettre le formulaire pendant l'auto-reconnexion au montage entrait en collision avec `reconnectRoom` sur le même socket — annule proprement la reconnexion en vol (`initialRestoreForRef.current = roomCode`, `clearReconnectTimers()`, `resetSessionRefs()`, `teardownClient()`, reset `connectionStatus`/`showManualRetry`) avant `ensureClient()`.
  - `[medium]` `[patch]` `Le99RoomHost.tsx` (`attemptReconnect` / `handleManualRetry`) — clic sur « Réessayer maintenant » avec `navigator.onLine === false` stoppait définitivement la boucle de retry — replanifie systématiquement `retryTimerRef` hors ligne (après clear éventuel).
  - `[medium]` `[patch]` `Le99RoomHost.tsx` (`attemptReconnect`) — boucle infinie sur `INVALID_ROOM_CODE` absent des codes terminaux — traite `INVALID_ROOM_CODE` comme terminal en reconnexion.
  - `[medium]` `[patch]` `roomManager.ts` (`expiredTokens` / `OKR-3`) — `Set` non borné et pollution `room_reconnect { success: false }` sur `leave`/`host_kick`/tentatives répétées — remplace par `Map<string, ExpiredTokenReason>` et `reportedFailedReconnectTokens` bornés à `200`, et n'émet `success: false` qu'une fois par jeton expiré pour `grace_expired`.
  - `[medium]` `[patch]` `roomManager.ts` (`reconnectPlayer`) — reprise silencieuse du rôle d'hôte quand `room.hostPlayerId === null` — émet `options.onHostTransferred` (`reason: 'disconnect_timeout'`, `previousHostPlayerId: null`) lors de la reprise.
  - `[low]` `[patch]` `roomManager.ts` (`sweepExpiredRooms`) — absence de `room_finish` à l'expiration d'un salon `'playing'` — ajoute `'expired'` à `RoomFinishReason` et appelle `emitRoomFinishTelemetryOnce(room, 'expired', currentMs)` avant suppression.
  - `[low]` `[patch]` `story-...-plan.md` (*Design Notes*) — note obsolète sur l'ordre d'expulsion multi-onglets — alignée sur la validation lecture seule `canReconnect` + `await socket.join` puis mutation/expulsion/ack synchrones.

## Design Notes

- **Horloge serveur déterministe (`AD-6`, `ST-4`)** : `hostRescueReady` est calculé côté serveur avec `absentAtTurnSinceMs = Math.max(disconnectedAtMs, turnStartedAtMs ?? disconnectedAtMs)`. Le ticker `lifecycleIntervalMs` (défaut `1000 ms`) appelle `sweepLifecycle()` qui pousse les transitions (`host_transfer`, `host_rescue_ready`, `grace_expired`) au fil de l'eau, sans dépendre de l'horloge mobile du client.
- **Multi-onglets sans course critique** : `canReconnect` valide le jeton en lecture seule (`crypto.timingSafeEqual`) avant `await socket.join(roomCode)` ; après jointure et vérification de `socket.connected`, `reconnectPlayer`, le détachement de l'ancien `socketId`, l'expulsion `room:session_evicted` (`multi_tab`), l'`ack`, la main privée `HAND` et la diffusion `ROOM_STATE` s'enchaînent de façon synchrone (aucun `await` intermédiaire). Le client ne purge pas `room_token:{roomCode}` sur `multi_tab` pour préserver le nouvel onglet actif.
- **Purge `room_token:{roomCode}`** : effacé sur départ volontaire, `ROOM_EXPIRED`, `SESSION_EXPIRED`, `SESSION_EVICTED` (`kicked`/`grace_expired`), et dès que `phase === 'finished'` avec `connectedCount < minPlayers` (aucune revanche possible). En revanche, conservé brièvement tant qu'une revanche reste possible sur `phase === 'finished'` afin de survivre à un rafraîchissement accidentel.
- **`playerCount` pour `room_finish` (`OKR-3`)** : `room.roundInitialPlayerCount` est capturé au lancement de manche (`2..10`) afin que les fins causées par retrait (`2 → 1` joueur) respectent toujours la contrainte Zod `min(2).max(10)`.

## Verification

**Commands:**
- `pnpm build` -- expected: compilation `shared`, `server` et `web` sans erreur ; bundle `apps/web/dist` sans `zod`, `node:fs` ni URL CDN.
- `pnpm typecheck` -- expected: 0 erreur TypeScript sur les 3 paquets.
- `pnpm test` -- expected: tous les tests `Vitest` verts, dont `rooms-resilience.test.ts` (horloge simulée `25 s`/`120 s`, multi-onglets, relais hôte lobby+partie, `SESSION_EXPIRED`, `< 2` joueurs, `room_reconnect`/`room_finish`).

**Manual checks (if no CLI):**
- Test live Socket.IO local sur `127.0.0.1` (port éphémère, `TELEMETRY_DIR=/tmp/cdi-tel-42`) : salon 3 sockets, déconnexion/reconnexion joueur avec `reconnectToken` (vérification main + `room_reconnect` JSONL), départ volontaire hôte (vérification `room:host_transferred`), arrêt propre et suppression de `/tmp/cdi-tel-42`.

## Auto Run Result

- Status: built
- Summary: Implémentation complète de la résilience temps réel du salon QR *Le 99* (`E04-REQ-08`, `E04-REQ-09`, `E04-REQ-10`, `E04-REQ-12`, `INV-4`, `INV-5`, `OKR-3`) : reconnexion automatique `< 5 s` par `room_token:{roomCode}` (bouton manuel `> 5 s`), expulsion multi-onglets propre, re-masquage immédiat `< 100 ms` (`ST-5`/`ST-4`), secours hôte `25 s` strictement à l'arrivée du tour, relais d'hôte automatique en salle d'attente et en partie (`25 s` sur coupure, immédiat sur départ volontaire), grâce `120 s` (`4` cartes sous la pioche, `SESSION_EXPIRED`, clôture `< 2` joueurs) et journalisation serveur `room_reconnect`/`room_finish` validée par Zod.
- Files changed:
  - `packages/shared/src/contracts/le99-client.ts` -- Événements/types `4.2`, `HOST_RESCUE_NOT_READY`, `TRANSPORT_ERROR` et métadonnées publiques présence/secours.
  - `packages/shared/src/contracts/le99.ts` -- Schémas Zod `.strict()` pour `room:reconnect`, `room:host_skip`, `room:host_kick`.
  - `apps/server/src/modules/rooms/roomManager.ts` -- Machine à états de résilience (`reconnectPlayer`, `hostSkipPlayer`, `hostKickPlayer`, `sweepLifecycle`, `getPrivateHand`, `expiredTokens`, télémétrie `OKR-3`).
  - `apps/server/src/modules/rooms/registerRoomsSocket.ts` -- Câblage Socket.IO, rate-limit `reconnect` dédié (IP + hash jeton), expulsion multi-onglets immédiate, relecture `latestState`/`latestHand`, ticker `sweepLifecycle` et écriture JSONL `telemetryStore`.
  - `apps/server/src/modules/rooms/index.ts`, `apps/server/src/app.ts` -- Exports et injection de `telemetryStore` dans `registerRoomsSocket`.
  - `apps/server/src/modules/rooms/rooms-resilience.test.ts` -- 8 tests horloge simulée et intégration Socket.IO/JSONL couvrant toute la matrice `4.2`.
  - `apps/web/src/features/le99/roomClient.ts`, `roomStore.ts` -- Méthodes client `4.2`, `TRANSPORT_ERROR`, `isConnected()`, états `ST-4`, `SESSION_EXPIRED`, `shouldClearRoomTokenOnFinished`.
  - `apps/web/src/features/le99/Le99RoomHost.tsx`, `Le99TableView.tsx`, `Le99LobbyView.tsx` -- Reconnexion auto `< 5 s` + bouton manuel `> 5 s`, verrou `acquireActiveGameLock`, re-masquage zéro-frame `pendingCard`/`HoldToReveal`, bandeaux `ST-4`, relais hôte et contrôles « Passer son tour » / « Retirer du salon ».
  - `apps/web/src/features/le99/le99.test.ts` -- Tests unitaires des helpers `ST-4`, `SESSION_EXPIRED`, `shouldClearRoomTokenOnFinished`.
- Review findings breakdown:
  - Pass `quick` (1re passe) : `14` constats — `6 high`, `5 medium`, `3 low`, `0 false`, `0 maybe-false` (`14` patchés, `0` différés, `0` rejetés).
  - Pass `quick` (`followup_pass`) : `10` constats — `4 high`, `4 medium`, `2 low`, `0 false`, `0 maybe-false` (`10` patchés, `0` différés, `0` rejetés).
- Follow-up review recommendation: `true` (`followup_pass` : `4 high`, `4 medium`, `2 low` patchés). Risques non vérifiés mécaniquement : courses réseau réelles `tab2`/`tab3` + changement de joueur dans le même salon via Socket.IO live, comportement `offline`/`online` + bouton « Réessayer maintenant » / changement de route `/room/:code` en vol sur navigateur mobile réel, et rendu `375px` des bandeaux `ST-4` / boutons hôte `25 s`.
- Verification performed:
  - `pnpm build` : OK (`shared`, `server`, `web`, pré-cache PWA `25 entries`, `955.32 KiB`).
  - `pnpm typecheck` : OK (`0` erreur TypeScript sur les 3 paquets).
  - `pnpm test` : OK — `@cdi/shared` `68/68`, `@cdi/server` `41/41` (dont `rooms-resilience.test.ts` `10/10`), `@cdi/web` `68/68`.
  - Audit bundle `apps/web/dist/assets/*.js` : `BUNDLE_CLEAN` (zéro `node:fs`, `zod` ni URL CDN).
  - Test live Socket.IO local (1re passe, `127.0.0.1`, port éphémère, `TELEMETRY_DIR=/tmp/cdi-tel-42`) : OK (`roomCode: Z7XG`, `reconnect_ms: 9`, main 4 cartes intacte, `evictionReason: multi_tab`, `newHostPseudo: Sam`, `1` événement `room_reconnect` JSONL sans pollution multi-onglets, arrêt propre et nettoyage `/tmp/cdi-tel-42`).
- Residual risks:
  - Avertissement Vite taille bundle (`index-DOeXbfN9.js` : `572.04 kB`, `154.05 kB` gzip) non bloquant.
  - Validation E2E navigateur mobile réel (coupure 4G DevTools/smartphone, `pointercancel`, affichage boutons `25 s`, retour en ligne `2 s`) à exécuter en dev avant merge prod.
