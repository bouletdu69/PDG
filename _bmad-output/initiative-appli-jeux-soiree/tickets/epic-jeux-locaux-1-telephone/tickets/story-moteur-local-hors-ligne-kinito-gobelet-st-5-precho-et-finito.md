---
id: 1
type: story
title: "Moteur local hors-ligne, Kinito (gobelet ST-5), Précho et Finito"
parent: "epic-jeux-locaux-1-telephone"
covers: ["E03-REQ-01", "E03-REQ-02", "E03-REQ-03", "E03-REQ-04", "E03-REQ-09"]
okrs: ["OKR-1", "OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3"]
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
after: ["1.3", "2.2"]
refined: true
hitl: false
risk: low
---

# Moteur local hors-ligne, Kinito (gobelet ST-5), Précho et Finito

## Description

Branche les 3 premiers jeux phares locaux sur le slot CTA « Lancer sur 1 tel » et la coquille plein écran `E01` : *Kinito* (gobelet caché *hold-to-reveal* `ST-5`), *Précho* (2 capsules + 0/1/2 dés) et *Finito* (2 dés façon Kinito), jouables hors-ligne avec télémétrie `OKR-1`.

## Requirements

- **E03-REQ-01 — Lancement 1 tel hors-ligne :** LORSQUE le joueur lance un des 6 jeux phares, le client doit ouvrir la partie dans la coquille plein écran `E01`.
- **E03-REQ-02 — Kinito (gobelet caché `ST-5`) :** LORSQUE *Kinito* démarre, le moteur local doit lancer 2 dés sous gobelet masqué révélé par *hold-to-reveal* (`ST-5`).
- **E03-REQ-03 — Précho (capsules et dés) :** LORSQUE *Précho* démarre, le moteur local doit simuler 2 capsules, 0/1/2 dés et le suivi de l'état Précho.
- **E03-REQ-04 — Finito (2 dés façon Kinito) :** LORSQUE *Finito* démarre, le moteur local doit gérer les lancers de 2 dés et le suivi des gorgées selon la difficulté choisie.
- **E03-REQ-09 (OKR-1) — Mesure lancement local :** LORSQUE une partie locale démarre, le client doit enregistrer `game_launch` (mode `jouable_local`) pour mesurer `OKR-1`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Gratuité totale), `INV-2` (Accès invité sans friction), `INV-3` (Accès rapide 1 tap).
- Must not change: joueurs locaux anonymes par défaut (zéro saisie obligatoire), dock bas et bouton Profil masqués en partie plein écran (`E01`).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-01 | Clic « Lancer sur 1 tel » hors-ligne | Partie ouverte plein écran dans coquille `E01` avec sortie confirmée 1 tap | Test UI hors-ligne |
| E03-REQ-02 | Manche *Kinito* (appui maintenu puis relâchement) | Dés cachés au repos, visibles au maintien, re-masqués `< 100 ms` au relâchement | Test `Vitest` + UI |
| E03-REQ-03 | Manche *Précho* (0/1/2 dés + état Précho) | Capsules et dés cohérents, transition d'état Précho correcte | Test `Vitest` + UI |
| E03-REQ-04 | Manche *Finito* sur `souka`/`india`/`nico` | Calcul de gorgées et lancers 2 dés conformes aux règles | Test `Vitest` + UI |
| E03-REQ-09 | Lancement d'un des 3 jeux | `game_launch` enregistré avec `mode: "jouable_local"` | Test unitaire `Vitest` |

Verify: Hors-ligne, lancer *Kinito* (le gobelet se révèle au maintien et se re-masque au relâchement), *Précho* (2 capsules + dés + état Précho) et *Finito* jusqu'à fin de manche ; `game_launch` est tamponné et `Vitest` couvre les 3 moteurs purs.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/tickets/epic-jeux-locaux-1-telephone/epic-jeux-locaux-1-telephone.md`, section Requirements
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`, section Composants (`felt-tray`)
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#patrons-détats`
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#primitives-dinteraction`
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, AD-3 et AD-9
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Carte des épiques (E03)
