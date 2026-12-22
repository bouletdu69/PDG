---
id: 2
type: story
title: "Reconnexion auto < 5 s, secours 25 s, relais hôte, grâce 120 s et télémétrie OKR-3"
parent: "epic-salon-qr-le-99"
covers: ["E04-REQ-08", "E04-REQ-09", "E04-REQ-10", "E04-REQ-12"]
okrs: ["OKR-2", "OKR-3"]
invariants: ["INV-1", "INV-2", "INV-4", "INV-5"]
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
after: [1]
refined: true
hitl: false
risk: high
---

# Reconnexion auto < 5 s, secours 25 s, relais hôte, grâce 120 s et télémétrie OKR-3

## Description

Sur le serveur et la table **Le 99** de `4.1`, ajoute la résilience réseau complète : re-masquage immédiat (`< 100 ms`), reconnexion auto via `room_token` (`< 5 s`, bouton manuel `> 5 s`), secours hôte à `25 s` du tour, transfert d'hôte automatique, grâce `120 s` (`SESSION_EXPIRED`) et événements `room_reconnect`/`room_finish` (`OKR-3`).

## Requirements

- **E04-REQ-08 — Reconnexion auto `< 5 s` :** SI le réseau coupe, ALORS le client re-masque les cartes (`< 100 ms`) et se reconnecte via `room_token:{roomCode}` sans nouveau scan QR.
- **E04-REQ-09 — Secours hôte `25 s` et relais hôte :** SI un joueur actif coupe `25 s` à son tour, l'hôte peut passer/retirer ; si l'hôte coupe, le rôle transfère automatiquement.
- **E04-REQ-10 — Expiration grâce `120 s` :** SI un joueur absent atteint `120 s`, ALORS le serveur le retire, remet ses cartes sous la pioche et renvoie `SESSION_EXPIRED`.
- **E04-REQ-12 (OKR-3) — Mesure fiabilité salon QR :** LORSQUE une reconnexion ou fin de salon survient, le serveur doit journaliser `room_reconnect` et `room_finish` pour mesurer `OKR-3`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Gratuité totale), `INV-2` (Accès invité sans friction), `INV-4` (Confidentialité des mains cachées), `INV-5` (Résilience réseau en salon).
- Must not change: un joueur déconnecté hors de son tour n'est pas retiré avant `120 s` ; le bouton manuel « Réessayer maintenant » apparaît si la reconnexion dépasse `5 s` ; la clôture automatique survient si `< 2` joueurs actifs restent.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E04-REQ-08 | Coupure WS joueur puis reconnexion `< 5 s` et `> 5 s` | Cartes re-masquées `< 100 ms`, bandeau table, reconnexion sans scan, bouton manuel `> 5 s` | Test Socket.IO + UI |
| E04-REQ-09 | Coupure joueur actif `25 s` (horloge simulée) et coupure hôte | Boutons « Passer son tour » / « Retirer du salon » à `25 s` ; relais hôte automatique | Test horloge simulée `Vitest` |
| E04-REQ-10 | Joueur absent jusqu'à `120 s` puis reconnexion tardive | Retrait, 4 cartes remises sous la pioche, réponse `SESSION_EXPIRED` | Test `Vitest` |
| E04-REQ-12 | Reconnexion réussie et fin de partie | Événements `room_reconnect` et `room_finish` émis et validés | Test intégration `Vitest` |

Verify: Simuler des coupures 4G (joueur et hôte) montre le re-masquage immédiat, le bandeau table, la reconnexion auto `< 5 s` sans scan QR, le secours hôte à `25 s`, le relais hôte automatique et le retrait propre à `120 s` sans deadlock ; `room_reconnect` et `room_finish` sont émis.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/tickets/epic-salon-qr-le-99/epic-salon-qr-le-99.md`, section Requirements
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#patrons-détats`
- design — `_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html`
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, AD-6 et AD-9
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Invariants (`INV-5`) et OKRs (`OKR-3`)

## Notes

- Vérification supplémentaire (risque `high`) : exécuter un scénario `Vitest` avec reconnexions simultanées sur un second onglet (expulsion propre de l'ancien socket) et coupure de l'hôte en salle d'attente et en pleine manche pour prouver zéro deadlock et zéro perte de carte.
