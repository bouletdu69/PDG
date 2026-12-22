---
type: epic
title: "E04 — Salon multijoueur QR code et Le 99"
parent: "initiative-appli-jeux-soiree"
covers: ["CAP-5"]
okrs: ["OKR-2", "OKR-3"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5", "INV-6"]
sources:
  - "_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
companions:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
after: []
refined: true
risk: high
---

# E04 — Salon multijoueur QR code et Le 99

## Description

Livrer le serveur de salon temps réel autoritatif en mémoire (Socket.IO, plafonds mémoire et limitation de débit), l'entrée par QR code ou code court (`4–6` caractères) rejoignable en invité ou avec compte, la reconnexion automatique avec relais hôte, et le premier jeu multi-téléphones à mains cachées : **Le 99** (**score cumulé masqué**, décision `OQ-3`).

## Outcome

Un hôte crée un salon **Le 99**, au moins 3 amis rejoignent en scannant le QR code (mélange d'invités et de joueurs connectés) et jouent une partie complète jusqu'à 99 sans fuite de carte privée ni blocage réseau (`OKR-2`, `OKR-3`, `INV-4`, `INV-5`).

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | Adoption sur une vraie soirée (part des jeux lancés via la PWA plutôt que Discord) | 0 % | ≥ 50 % des parties de la soirée | ≥ 80 % des parties (dont ≥ 1 partie complète du **99** en multi QR) | 100 % sur 3 soirées d'affilée sans retour au Discord | Débrief terrain + événements `game_launch` et `room_finish` après soirée test | `4.1`, `4.2` |
| OKR-3 | Fiabilité du salon QR code (part des parties **Le 99** terminées sans crash ni blocage réseau) | N/A | ≥ 80 % avec reconnexion auto | ≥ 95 % avec reconnexion < 5 s et 0 désynchro de tour | ≥ 99 % même en 4G instable | Journal d'erreurs serveur de salon + `room_reconnect` / `room_finish` + débrief fin de soirée | `4.2` |

## Invariants

- **INV-1 — Gratuité totale :** La PWA doit ouvrir tous les jeux, modes et recettes de cocktails sans paiement ni mur payant.
- **INV-2 — Accès invité sans friction :** La PWA doit permettre de lire les règles, jouer en local ou rejoindre un salon QR sans compte.
- **INV-4 — Confidentialité des mains cachées :** SI un jeu distribue des cartes privées, ALORS le serveur de salon ne doit jamais les envoyer aux autres joueurs avant révélation.
- **INV-5 — Résilience réseau en salon :** SI un joueur coupe en multijoueur, ALORS le serveur de salon doit conserver sa main et son tour 120 s avec relais hôte automatique.
- **INV-6 — Avertissement majeur :** La PWA doit afficher le portail 18+ et la mention « L'abus d'alcool est dangereux pour la santé, à consommer avec modération. » avant accès.

## Requirements

- **E04-REQ-01 — Création et salle d'attente QR :** LORSQUE l'hôte crée un salon *Le 99*, le serveur doit générer un code `4–6` caractères et afficher QR code + liste des joueurs.
- **E04-REQ-02 — Entrée invité/connecté et homonymes :** LORSQUE un joueur rejoint, le serveur doit valider le pseudo (`2–16` car., suffixe homonyme), lire `auth-profiles` si connecté et limiter le débit.
- **E04-REQ-03 — Plafonds mémoire et rejets terminal :** Le serveur doit plafonner à `50` salons, `2–10` joueurs, `30 min` d'inactivité / `2 h` max et rejeter `ROOM_FULL`, `ROOM_ALREADY_STARTED`, `ROOM_NOT_FOUND`.
- **E04-REQ-04 — Confidentialité mains privées :** SI la partie distribue 4 cartes privées, ALORS le serveur doit n'envoyer à chaque socket que sa propre main et l'état public.
- **E04-REQ-05 — Moteur canonique Le 99 (score masqué) :** Le serveur doit arbitrer `Roi=70`, `Dame=sens`, `Valet=±10`, `As=1`, recyclage défausse, plancher `0`, `> 99` retour `0`, total **masqué** côté client.
- **E04-REQ-06 — Pose atomique à une main (`H-6`) :** LORSQUE un joueur pose une carte, le client applique `ST-5` + choix `±10` (`Valet`) et le serveur valide `turnId`/`actionId` atomiquement.
- **E04-REQ-07 — Vérification de contestation du score :** LORSQUE la table signale une erreur de calcul, le serveur doit révéler ponctuellement le total canonique et appliquer la règle `Souka`/`India`/`Nico`.
- **E04-REQ-08 — Reconnexion auto `< 5 s` :** SI le réseau coupe, ALORS le client re-masque les cartes (`< 100 ms`) et se reconnecte via `room_token:{roomCode}` sans nouveau scan QR.
- **E04-REQ-09 — Secours hôte `25 s` et relais hôte :** SI un joueur actif coupe `25 s` à son tour, l'hôte peut passer/retirer ; si l'hôte coupe, le rôle transfère automatiquement.
- **E04-REQ-10 — Expiration grâce `120 s` :** SI un joueur absent atteint `120 s`, ALORS le serveur le retire, remet ses cartes sous la pioche et renvoie `SESSION_EXPIRED`.
- **E04-REQ-11 — Archivage optionnel `E02` :** LORSQUE une partie se termine, le module `rooms` doit archiver les sessions `terminee` des joueurs connectés via `auth-profiles` et `session.ts`.
- **E04-REQ-12 (OKR-3) — Mesure fiabilité salon QR :** LORSQUE une reconnexion ou fin de salon survient, le serveur doit journaliser `room_reconnect` et `room_finish` pour mesurer `OKR-3`.
- **E04-REQ-13 (OKR-2) — Mesure adoption multi QR :** LORSQUE un salon démarre, le client doit émettre `game_launch` (mode `jouable_multi`) pour mesurer l'adoption soirée (`OKR-2`).

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **4.1** | Salon QR, salle d'attente, moteur autoritatif *Le 99* (score masqué) et table à une main | `E04-REQ-01`, `E04-REQ-02`, `E04-REQ-03`, `E04-REQ-04`, `E04-REQ-05`, `E04-REQ-06`, `E04-REQ-07`, `E04-REQ-11`, `E04-REQ-13` | `INV-1`, `INV-2`, `INV-4`, `INV-6` | `OKR-2` |
| **4.2** | Reconnexion auto `< 5 s`, secours `25 s`, relais hôte, grâce `120 s` et télémétrie `OKR-3` | `E04-REQ-08`, `E04-REQ-09`, `E04-REQ-10`, `E04-REQ-12` | `INV-1`, `INV-2`, `INV-4`, `INV-5` | `OKR-2`, `OKR-3` |

## Done when

- Un hôte crée un salon **Le 99**, ≥ 3 amis (mélange d'invités et connectés) rejoignent via QR code ou code court après `18+` (`INV-6`) sans nouveau scan.
- La partie complète respecte les règles canoniques (score cumulé **masqué**, contestation vérifiée côté serveur, `Valet ±10` à une main `H-6`, main cachée `ST-5`/`INV-4`).
- En cas de coupure 4G, reconnexion `< 5 s` via `room_token:{roomCode}`, secours hôte `25 s`, transfert d'hôte automatique et retrait à `120 s` (`INV-5`, `AD-6`, `ST-4`).
- Plafonds `AD-5` et rate-limit `AD-9` actifs ; `room_reconnect`/`room_finish` émis (`OKR-3`) ; archivage `E02` opérationnel sans empêcher de jouer si `cdi-db` tombe.
- La suite `Vitest` passe sur la machine à états **Le 99**, zéro fuite de main privée en multi-clients et zéro deadlock sur coupure hôte.

## Boundaries

- Consomme `E01` : socle Fastify/Caddy WS, *Fiche Jeu* (slot CTA), portail `18+` conservant `/room/:code`, télémétrie OKR, wrapper `storage`, coquille partie plein écran et primitive *hold-to-reveal* (`ST-5`).
- Consomme `E02` : interface interne `auth-profiles` et contrat `packages/shared/src/contracts/session.ts`.
- Non-goal: Autres jeux multijoueur temps réel en V1.
- Non-goal: Adaptateur Redis Socket.IO ou migration hors Netcup (V2 publique selon `OQ-5`).

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md`, section Capabilities
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Carte des épiques (E04)
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`
- experience — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md`, sections `ST-4`, `ST-5`, Primitives d'interaction (`H-6`) et Parcours 2 (`UJ-2`)
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, décisions `AD-1`, `AD-2`, `AD-3`, `AD-5`, `AD-6`, `AD-7`, `AD-9` et Index des contrats

## Notes

- Decision: [2026-12-21] **OQ-3 — Score cumulé masqué dans Le 99** — le total cumulé reste masqué aux joueurs (annonce à voix haute pour préserver l'erreur de calcul) ; le serveur conserve l'état canonique caché pour arbitrer `99` précis, dépassement `> 99`, recyclage de la défausse et vérification sur contestation.
- Decision: [2026-12-21] Choix 1-A — `E04` dépend d'`E02` pour consommer l'interface interne `auth-profiles` et `packages/shared/src/contracts/session.ts`.
- Decision: [2026-12-21] Choix 3-Oui — `E04` réutilise le socle partagé d'`E01` (wrapper `storage`, slot CTA Fiche Jeu, coquille partie plein écran et *hold-to-reveal* `ST-5`).
- Decision: [2026-12-21] **Séquencement `4.1 → 4.2`** — voie unique sur `apps/server/src/modules/rooms`, `apps/web/src/features/le99` et `packages/shared/src/contracts/le99.ts`.
- Assumption: Règles canoniques complémentaires de *Le 99* retenues pour V1 : `minPlayers = 2`, `maxPlayers = 10`, plancher à `0`, `Dame` à 2 joueurs = inverse le sens / fait rejouer, dépassement `> 99` = cul sec et retour à `0`.
