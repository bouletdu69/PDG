---
id: 2
type: story
title: "Catalogue des 30 jeux, Fiche Jeu, Le Bar et garde-fou INV-7"
parent: "epic-taverne-catalogue-bar"
covers: ["E01-REQ-07", "E01-REQ-08", "E01-REQ-09", "E01-REQ-10", "E01-REQ-11", "E01-REQ-12", "E01-REQ-13"]
okrs: ["OKR-1", "OKR-2"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-7"]
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html"
  - "_bmad-output/design-direction-appli-jeux-soiree/mockups/taverne-vivante-cel-shading.html"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
after: [1]
refined: true
hitl: false
risk: medium
---

# Catalogue des 30 jeux, Fiche Jeu, Le Bar et garde-fou INV-7

## Description

Sur le shell et le wrapper `storage` de `S1`, un invité parcourt les 30 jeux Discord typés (zone unique stricte, compteurs dynamiques) avec recherche normalisée et rebond de filtre, consulte chaque Fiche Jeu (variantes `Souka / India / Nico` et slot CTA) et ouvre l'ardoise Le Bar vide. Livre le catalogue, Le Bar et le tampon client `OKR-1` consommés par `S3`, protégés par `Vitest` `INV-7`.

## Requirements

- **E01-REQ-07 — Catalogue statique 30 jeux :** Le paquet partagé doit exposer les 30 jeux Discord typés (zone unique stricte, variantes `Souka / India / Nico` ou `unique`) et compteurs dynamiques.
- **E01-REQ-08 — Tiroir Catalogue et recherche normalisée :** LORSQUE le joueur tape dans le tiroir Catalogue, le client doit filtrer instantanément sans accents ni tirets avec filtres et bouton `×`.
- **E01-REQ-09 — Recherche vide avec rebond :** SI la recherche renvoie zéro jeu, ALORS le tiroir doit proposer « Effacer la recherche » et le rebond global si un filtre masque des résultats.
- **E01-REQ-10 — Fiche Jeu, difficultés et slot CTA :** LORSQUE le joueur ouvre une Fiche Jeu, le client doit afficher ses variantes existantes (défaut `india` sinon 1re), le retour et le slot CTA.
- **E01-REQ-10.1 — Variante unique :** SI un jeu n'a qu'une variante, ALORS la Fiche Jeu doit afficher le badge `Règle unique`.
- **E01-REQ-10.2 — Entrée code sur Le 99 :** LORSQUE la Fiche Jeu de *Le 99* s'ouvre, le client doit exposer « Rejoindre avec un code ».
- **E01-REQ-11 — Ardoise Le Bar et état vide :** SI aucune recette n'est configurée au Bar, ALORS le tiroir Le Bar doit afficher « L'ardoise du Bar arrive bientôt. » sans recette fictive.
- **E01-REQ-12 — Garde-fou anonymisation publique :** SI `PUBLIC_RELEASE=true` et qu'un nom civil ou élément `publicSafe: false` existe dans catalogue, variantes, recettes ou slugs, ALORS `Vitest` doit bloquer le build.
- **E01-REQ-12.1 — Fail-closed liste noire :** SI `PUBLIC_RELEASE=true` et que la liste noire locale `INV-7` manque, ALORS `Vitest` doit échouer et bloquer le build.
- **E01-REQ-13 (OKR-1) — Mesure vitesse d'accès :** LORSQUE une session démarre ou qu'un jeu s'ouvre, le client doit tamponner `session_start` et `game_launch` pour mesurer `OKR-1`.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Gratuité totale), `INV-2` (Accès invité sans friction), `INV-3` (Accès rapide 1 tap), `INV-7` (Anonymisation avant ouverture publique).
- Must not change: jamais deux tiroirs empilés (la Fiche Jeu remplace le Catalogue), zéro compteur figé en dur (`{totalCount}`, `{playableCount}` dynamiques), zéro recette fictive au Bar.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-07 | Inspection du catalogue compilé | 30 jeux typés, chaque jeu dans `table_de_jeu` OU `scene_canape`, compteurs exacts | Test `Vitest` |
| E01-REQ-08 | Saisie `precho`, `chiffou doigts`, espaces seuls | *Précho* et *Chiffou-doigts* trouvés ; espaces traités comme vide ; bouton `×` actif | Test `Vitest` + UI |
| E01-REQ-09 | Saisie `prechot` ou recherche masquée par filtre | État vide avec « Effacer la recherche » et rebond « Chercher dans les `{totalCount}` jeux » | Test UI |
| E01-REQ-10 / 10.1 / 10.2 | Ouverture Fiche Jeu (1, 2 ou 3 variantes) et *Le 99* | Défaut `india` sinon 1re, `Règle unique` si 1 seule, « Rejoindre avec un code » sur *Le 99*, slot CTA et retour `← {totalCount} Jeux` | Test UI |
| E01-REQ-11 | Ouverture du tiroir `Le Bar` | Message exact « L'ardoise du Bar arrive bientôt. », 0 recette fictive | Test UI |
| E01-REQ-12 / 12.1 | `PUBLIC_RELEASE=true` avec nom interdit, `publicSafe: false` ou liste absente | `Vitest` échoue dans les 3 cas (*fail-closed*) | Test négatif `Vitest` |
| E01-REQ-13 | Ouverture de session puis ouverture d'un jeu | `session_start` et `game_launch` présents dans le tampon client avec horodatage UTC | Test unitaire `Vitest` |

Verify: Chercher `precho` ou `chiffou doigts` trouve le bon jeu, une requête vide propose « Effacer la recherche » (et rebond global si filtrée), chaque Fiche Jeu sélectionne `india` sinon la 1re variante, Le Bar affiche « L'ardoise du Bar arrive bientôt. », le tampon `OKR-1` enregistre `session_start`/`game_launch` et `Vitest` (dont `PUBLIC_RELEASE=true`) passe.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/tickets/epic-taverne-catalogue-bar/epic-taverne-catalogue-bar.md`, section Requirements
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`, section Composants
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#patrons-de-composants`
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#patrons-détats`
- design — `_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html`
- design — `_bmad-output/design-direction-appli-jeux-soiree/mockups/taverne-vivante-cel-shading.html`
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, AD-3, AD-8 et Index des contrats
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Invariants (INV-7)

## Notes

- Open question: **OQ-2** (non bloquant, pendant `S2`) — corriger le doublon d'étiquette *India* sur *Dutch* et confirmer la rédaction de *Le dealeur (Nico)* et *Pyramide de l'ivresse (bluff)* lors de l'import des 30 fiches.
- Fichiers locaux hors Git : l'archive source des 30 règles (`_bmad-output/backup-discord-jeux.md`) et la liste noire `INV-7` ne doivent jamais être commitées ; le test `INV-7` lit le chemin de la liste noire via variable d'environnement locale.
- Decision: [2026-12-21] `OQ-1` appliquée — aucune recette fictive de prototype Stitch ne doit être copiée dans le catalogue du Bar.
