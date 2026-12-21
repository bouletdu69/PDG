---
id: 2
type: story
title: "Favoris épinglés, contrat session.ts, file hors-ligne, interface auth-profiles et script pg_dump"
parent: "epic-comptes-personnage-historique"
covers: ["E02-REQ-07", "E02-REQ-08", "E02-REQ-09", "E02-REQ-10", "E02-REQ-12"]
okrs: ["OKR-4"]
invariants: ["INV-1", "INV-2", "INV-7"]
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
after: [1]
refined: true
hitl: true
risk: medium
---

# Favoris épinglés, contrat session.ts, file hors-ligne, interface auth-profiles et script pg_dump

## Description

Sur le profil et `cdi-db` de `2.1`, livre les favoris épinglés sans doublon dans le catalogue, le contrat unique `session.ts`, la file de synchronisation hors-ligne, l'interface interne `auth-profiles` consommée par `E03`/`E04` et le script/modèle timer `pg_dump` quotidien (`14` j).

## Requirements

- **E02-REQ-07 — Favoris épinglés sans duplication :** LORSQUE un joueur connecté marque un favori, le catalogue doit l'épingler en tête de liste sans doublon et le synchroniser.
- **E02-REQ-08 — Contrat `session.ts` et historique :** Le paquet partagé doit exposer `session.ts` et archiver uniquement les parties `terminee` (les parties `abandonnee` sont ignorées).
- **E02-REQ-09 — File hors-ligne différée :** SI un joueur connecté agit hors-ligne, ALORS le client doit mettre favoris et fins de partie en file puis les rejouer au retour réseau.
- **E02-REQ-10 — Interface interne `auth-profiles` :** Le module `auth-profiles` doit exposer une interface interne typée pour lire les profils connectés et archiver les parties `terminee`.
- **E02-REQ-12 — Sauvegarde quotidienne `pg_dump` :** Le dépôt doit fournir le script et modèle de timer `systemd` `pg_dump` compressé vers `/home/boule/backups/cdi/` (rétention `14` jours).

## Invariants & Boundaries

- Binding invariants: `INV-1` (Gratuité totale), `INV-2` (Accès invité sans friction), `INV-7` (Anonymisation avant ouverture publique).
- Must not change: aucun accès direct de `apps/web` ou du module `rooms` aux tables SQL de `auth-profiles`, aucune sauvegarde stockée à l'intérieur du volume Docker.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-07 | Ajout d'un favori puis filtre/recherche catalogue | Jeu épinglé en tête sans doublon et persisté après rechargement | Tests API + UI |
| E02-REQ-08 | Envoi d'une session `terminee` et d'une `abandonnee` via `session.ts` | Seule `terminee` apparaît dans l'historique joueur | Test API `Vitest` |
| E02-REQ-09 | Favori + fin de partie simulés hors-ligne puis retour réseau | File locale vidée automatiquement et données persistées en base | Test `Vitest` + UI |
| E02-REQ-10 | Appel de l'interface interne `auth-profiles` | Lecture profil connecté et écriture session typées sans requête SQL croisée | Test unitaire `Vitest` |
| E02-REQ-12 | Exécution locale du script `pg_dump` sur `cdi-db` | Archive `.sql.gz` non vide créée et rotation `14` jours vérifiée | Test CLI Docker |

Verify: Un joueur connecté marque un favori qui s'épingle sans doublon ; hors-ligne, favoris et fin de partie sont mis en file puis synchronisés au retour réseau ; les parties `abandonnee` sont ignorées ; le script `pg_dump` produit un dump gzip vérifiable.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/tickets/epic-comptes-personnage-historique/epic-comptes-personnage-historique.md`, section Requirements
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#patrons-de-composants`
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#patrons-détats`
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, AD-3, AD-7 et Index des contrats
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Noms partagés et coutures

## Notes

- Étape humaine (`hitl = true`, regroupée en checklist finale) : activer l'unité timer `systemd` `pg_dump` sur l'hôte Netcup vers `/home/boule/backups/cdi/` après déploiement.
- Vérification autonome : l'historique et la file hors-ligne sont testés via le contrat `session.ts` sans dépendre de parties réelles `E03`/`E04`.
