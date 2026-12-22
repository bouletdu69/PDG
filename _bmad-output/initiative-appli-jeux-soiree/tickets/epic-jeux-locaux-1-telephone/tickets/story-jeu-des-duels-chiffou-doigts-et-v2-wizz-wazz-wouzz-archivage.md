---
id: 2
type: story
title: "Jeu des duels, Chiffou-doigts (et v2), Wizz Wazz Wouzz, archivage E02 et INV-7"
parent: "epic-jeux-locaux-1-telephone"
covers: ["E03-REQ-05", "E03-REQ-06", "E03-REQ-07", "E03-REQ-08", "E03-REQ-10"]
okrs: ["OKR-1", "OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-7"]
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
after: [1]
refined: true
hitl: false
risk: low
---

# Jeu des duels, Chiffou-doigts (et v2), Wizz Wazz Wouzz, archivage E02 et INV-7

## Description

Complète les 6 jeux locaux avec *Jeu des duels*, *Chiffou-doigts (et v2)* (dé multiplicateur `d6`/`d12`/`2d6`) et *Wizz Wazz Wouzz* (aide orale), ajoute la persistance `sessionStorage`/`WakeLock`, le raccord d'archivage optionnel `E02` (`session.ts` + file hors-ligne) et étend le test `Vitest` `INV-7` aux textes `E03`.

## Requirements

- **E03-REQ-05 — Jeu des duels (2 dés) :** LORSQUE *Jeu des duels* démarre, le moteur local doit lancer 2 dés, comparer les duels et suivre le perdant sans saisie obligatoire.
- **E03-REQ-06 — Chiffou-doigts et Wizz Wazz Wouzz :** Le moteur local doit fournir le dé multiplicateur (`d6`/`d12`/`2d6`) pour *Chiffou-doigts (et v2)* et l'aide orale pour *Wizz Wazz Wouzz*.
- **E03-REQ-07 — Persistance et résilience `cdi-db` :** SI l'onglet se suspend ou `cdi-db` tombe, ALORS le client doit restaurer la manche via `sessionStorage` et garder `WakeLock`.
- **E03-REQ-08 — Garde-fou `INV-7` sur textes `E03` :** SI `PUBLIC_RELEASE=true` et qu'un nom civil existe dans les textes `E03`, ALORS `Vitest` doit échouer et bloquer le build.
- **E03-REQ-10 (OKR-2) — Fin de partie et archivage `E02` :** LORSQUE une manche finit, le client doit émettre `local_game_finish` et archiver optionnellement via `session.ts` et file hors-ligne.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Gratuité totale), `INV-2` (Accès invité sans friction), `INV-3` (Accès rapide 1 tap), `INV-7` (Anonymisation avant ouverture publique).
- Must not change: zéro blocage en mode invité, les parties `abandonnee` ne sont jamais archivées dans l'historique joueur.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E03-REQ-05 | Manche *Jeu des duels* | Lancers 2 dés, comparaison et désignation du perdant sans saisie | Test `Vitest` + UI |
| E03-REQ-06 | *Chiffou-doigts (et v2)* (`d6`/`d12`/`2d6`) et *Wizz Wazz Wouzz* | Lancer multiplicateur exact ; aide orale lisible hors-ligne | Test `Vitest` + UI |
| E03-REQ-07 | Rechargement d'onglet en manche et `cdi-db` arrêté | Manche restaurée via `sessionStorage`, `WakeLock` demandé si supporté, jeu fluide | Test UI + négatif |
| E03-REQ-08 | `PUBLIC_RELEASE=true` avec nom civil injecté dans texte `E03` | `Vitest` échoue et bloque le build | Test négatif `Vitest` |
| E03-REQ-10 | Fin de partie invité puis joueur connecté hors-ligne | `local_game_finish` émis ; archivage en file uniquement si connecté | Test `Vitest` |

Verify: Les 6 jeux locaux se jouent hors-ligne (et survivent à un rechargement ou à `cdi-db` arrêté) ; `local_game_finish` est émis et une session `terminee` est archivée uniquement si connecté ; `Vitest PUBLIC_RELEASE=true` bloque tout nom civil dans les textes `E03`.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/tickets/epic-jeux-locaux-1-telephone/epic-jeux-locaux-1-telephone.md`, section Requirements
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#primitives-dinteraction`
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, AD-3, AD-4, AD-7 et AD-8
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Invariants (INV-7)
