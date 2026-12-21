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
refined: false
risk: high
---

# E04 — Salon multijoueur QR code et Le 99

## Description

Livrer le serveur de salon temps réel autoritatif en mémoire (Socket.IO, plafonds mémoire et limitation de débit), l'entrée par QR code ou code court (`4–6` caractères) rejoignable en invité ou avec compte, la reconnexion automatique avec relais hôte, et le premier jeu multi-téléphones à mains cachées : **Le 99**.

## Outcome

Un hôte crée un salon **Le 99**, au moins 3 amis rejoignent en scannant le QR code (mélange d'invités et de joueurs connectés) et jouent une partie complète jusqu'à 99 sans fuite de carte privée ni blocage réseau (`OKR-2`, `OKR-3`, `INV-4`, `INV-5`).

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-2 | Adoption sur une vraie soirée (part des jeux lancés via la PWA plutôt que Discord) | 0 % | ≥ 50 % des parties de la soirée | ≥ 80 % des parties (dont ≥ 1 partie complète du **99** en multi QR) | 100 % sur 3 soirées d'affilée sans retour au Discord | Débrief terrain + événements `game_launch` et `room_finish` après soirée test | À définir au raffinage |
| OKR-3 | Fiabilité du salon QR code (part des parties **Le 99** terminées sans crash ni blocage réseau) | N/A | ≥ 80 % avec reconnexion auto | ≥ 95 % avec reconnexion < 5 s et 0 désynchro de tour | ≥ 99 % même en 4G instable | Journal d'erreurs serveur de salon + `room_reconnect` / `room_finish` + débrief fin de soirée | À définir au raffinage |

## Invariants

- **INV-1 — Gratuité totale :** La PWA doit ouvrir tous les jeux, modes et recettes de cocktails sans paiement ni mur payant.
- **INV-2 — Accès invité sans friction :** La PWA doit permettre de lire les règles, jouer en local ou rejoindre un salon QR sans compte.
- **INV-4 — Confidentialité des mains cachées :** SI un jeu distribue des cartes privées, ALORS le serveur de salon ne doit jamais les envoyer aux autres joueurs avant révélation.
- **INV-5 — Résilience réseau en salon :** SI un joueur coupe en multijoueur, ALORS le serveur de salon doit conserver sa main et son tour 120 s avec relais hôte automatique.
- **INV-6 — Avertissement majeur :** La PWA doit afficher le portail 18+ et la mention « L'abus d'alcool est dangereux pour la santé, à consommer avec modération. » avant accès.

## Done when

- Un hôte crée un salon **Le 99** depuis le slot CTA de sa *Fiche Jeu* (« Créer un salon QR »), affiche un QR code contrasté + code court (`4–6` caractères majuscules sans ambiguïté), et ≥ 3 amis (mélange d'invités et de comptes connectés, pseudos `2–16` caractères avec suffixation d'homonymes) rejoignent après passage `18+` (`INV-6`) sans nouveau scan.
- La partie complète du **99** respecte les bornes (`minPlayers = 2`, `maxPlayers = 10`, clôture si `< 2` actifs), le recyclage automatique de la défausse, la pose à une main (`H-6` avec choix `+10`/`-10` sur le `Valet`) et la main cachée stricte (`ST-5`, `INV-4`).
- En cas de coupure 4G, les cartes se re-masquent (`< 100 ms`), le client se reconnecte en `< 5 s` via `room_token:{roomCode}` (`OKR-3` Bon), l'hôte dispose des actions de secours après `25 s` à compter du tour du joueur absent, le rôle d'hôte est transféré automatiquement si l'hôte coupe, et la grâce de `120 s` retire proprement le joueur absent (`INV-5`, `AD-6`, `ST-4`).
- Les plafonds et protections `AD-5` / `AD-9` sont actifs (`50` salons max, expiration `30 min` d'inactivité / `2 h` max avec alerte `5 min` avant, `turnId`/`actionId` atomiques, rejet `ROOM_ALREADY_STARTED` / `ROOM_NOT_FOUND` / `ROOM_FULL`, limitation de débit Socket.IO) et la route `/room/:code` ouverte hors-ligne affiche l'écran hors-ligne dédié (`ST-3`).
- La suite `Vitest` couvre la machine à états **Le 99** (`INV-4`, `INV-5`, `AD-5`, `AD-6`), `room_reconnect` / `room_finish` alimentent la télémétrie OKR, et les parties `terminee` des joueurs connectés sont archivées via `auth-profiles` / `session.ts` (sans dépendre de `cdi-db` pour jouer).

## Boundaries

- Consomme `E01` : socle Fastify/Caddy WS (`wss://cdi.bouletech.com`), *Fiche Jeu* (slot CTA), portail `18+` conservant `/room/:code`, télémétrie OKR, wrapper `storage`, coquille partie plein écran (gel reload SW + confirmation de sortie 1 tap) et primitive *hold-to-reveal* (`ST-5`).
- Consomme `E02` : interface interne `auth-profiles` (lecture des profils connectés) et contrat `packages/shared/src/contracts/session.ts` (archivage des parties `terminee` dans l'historique).
- Non-goal: Autres jeux multijoueur temps réel en V1.
- Non-goal: Adaptateur Redis Socket.IO ou migration hors Netcup (différé à la V2 publique selon `OQ-5`).

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md`, section Capabilities
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Carte des épiques (E04)
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`
- experience — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md`, sections `ST-4`, `ST-5`, Primitives d'interaction (`H-6`) et Parcours 2 (`UJ-2`)
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, décisions `AD-1`, `AD-2`, `AD-3`, `AD-5`, `AD-6`, `AD-7`, `AD-9` et Index des contrats

## Notes

- Decision: [2026-12-21] **OQ-3 — Score cumulé masqué dans Le 99** — le total cumulé reste masqué aux joueurs (annonce à voix haute pour préserver l'erreur de calcul) ; le serveur conserve l'état canonique caché pour arbitrer `99` précis, dépassement `> 99`, recyclage de la défausse et vérification sur contestation.
- Assumption: Règles canoniques complémentaires de *Le 99* à confirmer au raffinage d'`E04` : `minPlayers = 2`, `maxPlayers = 10`, plancher à `0`, `Dame` à 2 joueurs (rejoue / inverse le sens selon convention standard à 2 joueurs), dépassement `> 99` = cul sec et retour à `0`.
- Decision: [2026-12-21] Choix 1-A — `E04` dépend d'`E02` pour consommer l'interface interne `auth-profiles` et le contrat `packages/shared/src/contracts/session.ts`.
- Decision: [2026-12-21] Choix 3-Oui — `E04` réutilise le socle partagé d'`E01` (wrapper `storage`, slot CTA Fiche Jeu, coquille partie plein écran et primitive *hold-to-reveal* `ST-5`) afin de pouvoir avancer en parallèle d'`E03`.
