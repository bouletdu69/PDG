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
refined: false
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
| OKR-1 | Vitesse d'accès au jeu (ouverture lien/QR → lancement règle ou partie locale) | > 60 s (recherche Discord ou installation d'app) | ≤ 30 s | ≤ 15 s | ≤ 8 s (PWA en cache) | Chronométrage terrain + événements `session_start -> game_launch` (tamponnés hors-ligne), lus après soirée test | À définir au raffinage |
| OKR-2 | Adoption sur une vraie soirée (part des jeux lancés via la PWA plutôt que Discord) | 0 % | ≥ 50 % des parties de la soirée | ≥ 80 % des parties (dont ≥ 1 partie complète du **99** en multi QR) | 100 % sur 3 soirées d'affilée sans retour au Discord | Débrief terrain + événements `game_launch` et `local_game_finish` après soirée test | À définir au raffinage |

## Invariants

- **INV-1 — Gratuité totale :** La PWA doit ouvrir tous les jeux, modes et recettes de cocktails sans paiement ni mur payant.
- **INV-2 — Accès invité sans friction :** La PWA doit permettre de lire les règles, jouer en local ou rejoindre un salon QR sans compte.
- **INV-3 — Accès rapide 1 tap :** La PWA doit afficher un accès en 1 tap vers les jeux et respecter le seuil Passable d'`OKR-1`.
- **INV-7 — Anonymisation avant ouverture publique :** SI le contenu passe en public, ALORS la PWA doit exclure tout nom civil du catalogue, variantes, recettes, slugs, textes `E03` et avatars.

## Done when

- Chacun des 6 jeux phares se lance depuis le slot CTA de sa *Fiche Jeu* (« Lancer sur 1 tel ») et se joue hors-ligne sur un seul téléphone jusqu'à la fin de manche (*Kinito* avec gobelet caché/révélé réutilisant *hold-to-reveal* `ST-5`, *Précho* simulateur 2 capsules + 0/1/2 dés + état Précho, *Chiffou-doigts (et v2)* lanceur d6/d12/2d6, *Wizz Wazz Wouzz* aide de table/suivi oral, *Jeu des duels* et *Finito*).
- Les joueurs locaux restent anonymes par défaut (zéro saisie obligatoire, prénoms courts optionnels uniquement pour les jeux avec score par joueur), l'état d'une manche est persisté en `sessionStorage` et `WakeLock` s'active si supporté.
- Les parties `terminee` émettent `local_game_finish` vers la télémétrie et s'archivent optionnellement via `session.ts` et la file hors-ligne `E02` uniquement pour un joueur connecté (les parties `abandonnee` sont ignorées).
- Les tests `Vitest` couvrent les règles pures des 6 jeux et étendent le contrôle `INV-7` (`AD-8`) à tous les textes embarqués d'`E03`.
- L'audit PWA hors-ligne confirme que les 6 jeux locaux restent entièrement jouables sans réseau (`ST-3`) même si `cdi-db` est indisponible.

## Boundaries

- Consomme `E01` : catalogue statique typé (`packages/shared/src/catalog/`), *Fiche Jeu* (slot CTA), pré-cache PWA hors-ligne, wrapper `storage`, coquille partie plein écran (gel reload SW + confirmation de sortie 1 tap), primitive *hold-to-reveal* (`ST-5`) et endpoint `POST /api/telemetry`.
- Consomme `E02` : contrat `packages/shared/src/contracts/session.ts` et file de synchronisation hors-ligne pour archiver optionnellement les parties `terminee` des joueurs connectés.
- Non-goal: Extension du mode « tout sur le téléphone » aux 23 autres jeux du catalogue (ajout manuel progressif après les soirées test).
- Non-goal: Multijoueur temps réel par QR code / **Le 99** (`E04`).

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md`, section Capabilities
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Carte des épiques (E03)
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`
- experience — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md`, sections Patrons de composants (`felt-tray`), `ST-3`, `ST-5` et Primitives d'interaction
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, décisions `AD-3`, `AD-4`, `AD-7`, `AD-8`, `AD-9`

## Notes

- Decision: [2026-12-21] Choix 1-A — `E03` dépend d'`E02` pour consommer `packages/shared/src/contracts/session.ts` et la file hors-ligne livrés une seule fois.
- Decision: [2026-12-21] Choix 3-Oui — `E03` réutilise le socle partagé d'`E01` (wrapper `storage`, slot CTA Fiche Jeu, coquille partie plein écran et primitive *hold-to-reveal* `ST-5`) afin de pouvoir avancer en parallèle d'`E04`.
