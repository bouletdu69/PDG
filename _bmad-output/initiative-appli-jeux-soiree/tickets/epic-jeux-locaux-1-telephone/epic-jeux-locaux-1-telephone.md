---
type: epic
title: "E03 — Jeux arbitrés sur 1 téléphone (6 jeux phares)"
parent: "initiative-appli-jeux-soiree"
covers: ["CAP-4"]
okrs: ["OKR-1", "OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-7"]
sources:
  - "_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
companions:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
after: []
refined: true
risk: low
---

# E03 — Jeux arbitrés sur 1 téléphone (6 jeux phares)

## Description

Livrer le mode « tout sur le téléphone » local et hors-ligne (1 téléphone partagé ou aide de table) pour les 6 jeux phares V1 : **Kinito**, **Wizz Wazz Wouzz**, **Jeu des duels**, **Précho**, **Chiffou-doigts (et v2)** et **Finito**, avec joueurs locaux anonymes par défaut, persistance contre la suspension d'onglet et archivage optionnel dans l'historique si le joueur est connecté.

## Outcome

La bande joue hors-ligne sur un seul téléphone une manche complète de chacun des 6 jeux phares sans matériel physique (hors doigts pour *Chiffou-doigts* et parole pour *Wizz Wazz Wouzz*), en remplaçant Discord (`OKR-1`, `OKR-2`).

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Vitesse d'accès au jeu (ouverture lien/QR → lancement règle ou partie locale) | > 60 s (recherche Discord ou installation d'app) | ≤ 30 s | ≤ 15 s | ≤ 8 s (PWA en cache) | Chronométrage terrain + événements `session_start -> game_launch` (tamponnés hors-ligne), lus après soirée test | `3.1`, `3.2` |
| OKR-2 | Adoption sur une vraie soirée (part des jeux lancés via la PWA plutôt que Discord) | 0 % | ≥ 50 % des parties de la soirée | ≥ 80 % des parties (dont ≥ 1 partie complète du **99** en multi QR) | 100 % sur 3 soirées d'affilée sans retour au Discord | Débrief terrain + événements `game_launch` et `local_game_finish` après soirée test | `3.1`, `3.2` |

## Invariants

- **INV-1 — Gratuité totale :** La PWA doit ouvrir tous les jeux, modes et recettes de cocktails sans paiement ni mur payant.
- **INV-2 — Accès invité sans friction :** La PWA doit permettre de lire les règles, jouer en local ou rejoindre un salon QR sans compte.
- **INV-3 — Accès rapide 1 tap :** La PWA doit afficher un accès en 1 tap vers les jeux et respecter le seuil Passable d'`OKR-1`.
- **INV-7 — Anonymisation avant ouverture publique :** SI le contenu passe en public, ALORS la PWA doit exclure tout nom civil du catalogue, variantes, recettes, slugs, textes `E03` et avatars.

## Requirements

- **E03-REQ-01 — Lancement 1 tel hors-ligne :** LORSQUE le joueur lance un des 6 jeux phares, le client doit ouvrir la partie dans la coquille plein écran `E01`.
- **E03-REQ-02 — Kinito (gobelet caché `ST-5`) :** LORSQUE *Kinito* démarre, le moteur local doit lancer 2 dés sous gobelet masqué révélé par *hold-to-reveal* (`ST-5`).
- **E03-REQ-03 — Précho (capsules et dés) :** LORSQUE *Précho* démarre, le moteur local doit simuler 2 capsules, 0/1/2 dés et le suivi de l'état Précho.
- **E03-REQ-04 — Finito (2 dés façon Kinito) :** LORSQUE *Finito* démarre, le moteur local doit gérer les lancers de 2 dés et le suivi des gorgées selon la difficulté choisie.
- **E03-REQ-05 — Jeu des duels (2 dés) :** LORSQUE *Jeu des duels* démarre, le moteur local doit lancer 2 dés, comparer les duels et suivre le perdant sans saisie obligatoire.
- **E03-REQ-06 — Chiffou-doigts et Wizz Wazz Wouzz :** Le moteur local doit fournir le dé multiplicateur (`d6`/`d12`/`2d6`) pour *Chiffou-doigts (et v2)* et l'aide orale pour *Wizz Wazz Wouzz*.
- **E03-REQ-07 — Persistance et résilience `cdi-db` :** SI l'onglet se suspend ou `cdi-db` tombe, ALORS le client doit restaurer la manche via `sessionStorage` et garder `WakeLock`.
- **E03-REQ-08 — Garde-fou `INV-7` sur textes `E03` :** SI `PUBLIC_RELEASE=true` et qu'un nom civil existe dans les textes `E03`, ALORS `Vitest` doit échouer et bloquer le build.
- **E03-REQ-09 (OKR-1) — Mesure lancement local :** LORSQUE une partie locale démarre, le client doit enregistrer `game_launch` (mode `jouable_local`) pour mesurer `OKR-1`.
- **E03-REQ-10 (OKR-2) — Fin de partie et archivage `E02` :** LORSQUE une manche finit, le client doit émettre `local_game_finish` et archiver optionnellement via `session.ts` et file hors-ligne.

## Story Coverage Matrix

| Story | Chunky Vertical Slice | Requirements Covered | Binding Invariants | OKRs Moved |
| --- | --- | --- | --- | --- |
| **3.1** | Moteur local hors-ligne, *Kinito* (gobelet `ST-5`), *Précho* et *Finito* | `E03-REQ-01`, `E03-REQ-02`, `E03-REQ-03`, `E03-REQ-04`, `E03-REQ-09` | `INV-1`, `INV-2`, `INV-3` | `OKR-1`, `OKR-2` |
| **3.2** | *Jeu des duels*, *Chiffou-doigts (et v2)*, *Wizz Wazz Wouzz*, résilience, archivage `E02` et `INV-7` | `E03-REQ-05`, `E03-REQ-06`, `E03-REQ-07`, `E03-REQ-08`, `E03-REQ-10` | `INV-1`, `INV-2`, `INV-3`, `INV-7` | `OKR-1`, `OKR-2` |

## Done when

- Chacun des 6 jeux phares se lance depuis « Lancer sur 1 tel » et se joue hors-ligne jusqu'à fin de manche sur un seul téléphone.
- Joueurs locaux anonymes par défaut, état persisté en `sessionStorage` et `WakeLock` activé si supporté ; les 6 jeux restent jouables si `cdi-db` tombe.
- Les parties `terminee` émettent `local_game_finish` et s'archivent optionnellement via `session.ts` et file hors-ligne `E02` pour un joueur connecté (les `abandonnee` sont ignorées).
- Les tests `Vitest` couvrent les règles pures des 6 jeux et étendent le contrôle `INV-7` à tous les textes `E03`.

## Boundaries

- Consomme `E01` : catalogue statique typé (`packages/shared/src/catalog/`), *Fiche Jeu* (slot CTA), pré-cache PWA hors-ligne, wrapper `storage`, coquille partie plein écran, primitive *hold-to-reveal* (`ST-5`) et `POST /api/telemetry`.
- Consomme `E02` : contrat `packages/shared/src/contracts/session.ts` et file de synchronisation hors-ligne.
- Non-goal: Extension aux 23 autres jeux du catalogue (ajout manuel progressif après soirées test).
- Non-goal: Multijoueur temps réel QR / **Le 99** (`E04`).

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md`, section Capabilities
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Carte des épiques (E03)
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`
- experience — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md`, sections Patrons de composants (`felt-tray`), `ST-3`, `ST-5` et Primitives d'interaction
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, décisions `AD-3`, `AD-4`, `AD-7`, `AD-8`, `AD-9`

## Notes

- Decision: [2026-12-21] Choix 1-A — `E03` dépend d'`E02` pour consommer `packages/shared/src/contracts/session.ts` et la file hors-ligne livrés une seule fois.
- Decision: [2026-12-21] Choix 3-Oui — `E03` réutilise le socle partagé d'`E01` (wrapper `storage`, slot CTA Fiche Jeu, coquille partie plein écran et *hold-to-reveal* `ST-5`).
- Decision: [2026-12-21] **Séquencement `3.1 → 3.2`** — voie unique sur `apps/web/src/features/local-games` et `packages/shared/src/games/` (parallélisable avec `E04` après `1.3` et `2.2`).
