---
id: 1
type: story
title: "Salon QR, salle d'attente, moteur autoritatif Le 99 (score masqué) et table à une main"
parent: "epic-salon-qr-le-99"
covers: ["E04-REQ-01", "E04-REQ-02", "E04-REQ-03", "E04-REQ-04", "E04-REQ-05", "E04-REQ-06", "E04-REQ-07", "E04-REQ-11", "E04-REQ-13"]
okrs: ["OKR-2"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-6"]
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
after: ["1.3", "2.2"]
refined: true
hitl: false
risk: high
---

# Salon QR, salle d'attente, moteur autoritatif Le 99 (score masqué) et table à une main

## Description

Livre la création/jonction de salon QR (code `4–6` car., rate-limit, plafonds `AD-5`, invité/connecté avec homonymes) et le jeu complet **Le 99** en mémoire avec mains privées (`INV-4`), pose atomique à une main (`H-6`/`ST-5`), **score cumulé masqué** (`OQ-3`) + contestation, archivage `E02` et télémétrie `OKR-2`.

## Requirements

- **E04-REQ-01 — Création et salle d'attente QR :** LORSQUE l'hôte crée un salon *Le 99*, le serveur doit générer un code `4–6` caractères et afficher QR code + liste des joueurs.
- **E04-REQ-02 — Entrée invité/connecté et homonymes :** LORSQUE un joueur rejoint, le serveur doit valider le pseudo (`2–16` car., suffixe homonyme), lire `auth-profiles` si connecté et limiter le débit.
- **E04-REQ-03 — Plafonds mémoire et rejets terminal :** Le serveur doit plafonner à `50` salons, `2–10` joueurs, `30 min` d'inactivité / `2 h` max et rejeter `ROOM_FULL`, `ROOM_ALREADY_STARTED`, `ROOM_NOT_FOUND`.
- **E04-REQ-04 — Confidentialité mains privées :** SI la partie distribue 4 cartes privées, ALORS le serveur doit n'envoyer à chaque socket que sa propre main et l'état public.
- **E04-REQ-05 — Moteur canonique Le 99 (score masqué) :** Le serveur doit arbitrer `Roi=70`, `Dame=sens`, `Valet=±10`, `As=1`, recyclage défausse, plancher `0`, `> 99` retour `0`, total **masqué** côté client.
- **E04-REQ-06 — Pose atomique à une main (`H-6`) :** LORSQUE un joueur pose une carte, le client applique `ST-5` + choix `±10` (`Valet`) et le serveur valide `turnId`/`actionId` atomiquement.
- **E04-REQ-07 — Vérification de contestation du score :** LORSQUE la table signale une erreur de calcul, le serveur doit révéler ponctuellement le total canonique et appliquer la règle `Souka`/`India`/`Nico`.
- **E04-REQ-11 — Archivage optionnel `E02` :** LORSQUE une partie se termine, le module `rooms` doit archiver les sessions `terminee` des joueurs connectés via `auth-profiles` et `session.ts`.
- **E04-REQ-13 (OKR-2) — Mesure adoption multi QR :** LORSQUE un salon démarre, le client doit émettre `game_launch` (mode `jouable_multi`) pour mesurer l'adoption soirée (`OKR-2`).

## Invariants & Boundaries

- Binding invariants: `INV-1` (Gratuité totale), `INV-2` (Accès invité sans friction), `INV-4` (Confidentialité des mains cachées), `INV-6` (Avertissement majeur).
- Must not change: le total cumulé ne transite jamais dans l'état public client hors contestation explicite (`OQ-3`) ; un salon `en_cours` rejette tout nouvel arrivant.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-01 / 02 | Création salon + jonction 2× « Sam » (invité + connecté) | Code `4–6` car. + QR ; pseudos `Sam` et `Sam 2` ; rate-limit actif | Test Socket.IO `Vitest` |
| E04-REQ-03 | 51e salon, 11e joueur, salon `en_cours` ou inconnu | Rejets `ROOM_CAPACITY_REACHED`, `ROOM_FULL`, `ROOM_ALREADY_STARTED`, `ROOM_NOT_FOUND` | Tests négatifs `Vitest` |
| E04-REQ-04 | Inspection des trames WS reçues par 4 sockets | Chaque socket reçoit uniquement ses 4 cartes privées | Test sécurité `Vitest` |
| E04-REQ-05 / 07 | `Roi=70`, `Valet ±10`, `> 99`, pioche vide + contestation | Score masqué au repos, recyclage défausse, contestation révèle le total exact | Test moteur `Vitest` |
| E04-REQ-06 | Double pose même `turnId`/`actionId` + geste `H-6` | 2e pose rejetée atomiquement ; seule la carte choisie est affichée en confirmation | Test `Vitest` + UI |
| E04-REQ-11 / 13 | Démarrage puis fin de manche avec joueur connecté | `game_launch` émis ; session `terminee` archivée via `auth-profiles` | Test intégration `Vitest` |

Verify: Un hôte crée un salon *Le 99*, 3 clients (invités et connecté) rejoignent via code/QR après `18+`, jouent des coups dont `Valet ±10` sans fuite de carte privée dans les trames WS, le score cumulé reste masqué sauf contestation, et `Vitest` valide les bornes et plafonds.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/tickets/epic-salon-qr-le-99/epic-salon-qr-le-99.md`, section Requirements
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`, section Composants (`felt-tray`, `banner-status`)
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#primitives-dinteraction`
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#parcours-clés`
- design — `_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html`
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, AD-5, AD-9 et Index des contrats
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Invariants (`INV-4`)

## Notes

- Vérification supplémentaire (risque `high`) : exécuter un test d'intégration multi-clients (`4` sockets simultanés) inspectant la sérialisation JSON brute de chaque événement serveur pour prouver l'absence totale de fuite de carte privée (`INV-4`) et de fuite du score cumulé masqué (`OQ-3`).
