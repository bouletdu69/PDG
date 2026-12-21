---
id: 1
type: story
title: "Base cdi-db, Google OAuth Better Auth, profil, avatars et RGPD"
parent: "epic-comptes-personnage-historique"
covers: ["E02-REQ-01", "E02-REQ-02", "E02-REQ-03", "E02-REQ-04", "E02-REQ-05", "E02-REQ-06", "E02-REQ-11"]
okrs: ["OKR-4"]
invariants: ["INV-1", "INV-2", "INV-7"]
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
after: ["1.3"]
refined: true
hitl: false
risk: medium
---

# Base cdi-db, Google OAuth Better Auth, profil, avatars et RGPD

## Description

Sur le socle `E01`, ajoute `cdi-db` (PostgreSQL 18 + Drizzle) avec résilience si DB tombe et livre la connexion optionnelle Google OAuth + Invité dans le tiroir Profil, avatars statiques, déconnexion/purge cache, suppression de compte, mentions RGPD et télémétrie `OKR-4`.

## Requirements

- **E02-REQ-01 — Base `cdi-db` dédiée et migrations :** `docker-compose.yml` doit lancer `cdi-db` (`postgres:18-alpine`) confiné sur `cdi_internal` (`192m`, `cpus:`, `pg_isready`) avec migrations Drizzle avant bind HTTP.
- **E02-REQ-02 — Résilience si `cdi-db` tombe :** SI `cdi-db` est indisponible, ALORS le serveur doit maintenir `E01` actif et dégrader proprement les routes Profil.
- **E02-REQ-03 — Tiroir Profil Google OAuth + Invité :** LORSQUE le joueur ouvre le tiroir Profil, le client doit proposer Google OAuth et « Continuer en Invité » sans mur de connexion.
- **E02-REQ-04 — Échec OAuth et retour d'origine :** SI Google OAuth échoue, ALORS le tiroir doit afficher « Connexion impossible pour le moment. » et restaurer la route `returnTo` après succès.
- **E02-REQ-05 — Profil, avatar statique et déconnexion :** LORSQUE le joueur modifie son pseudo ou avatar, l'API doit persister le profil ; la déconnexion purge le cache local.
- **E02-REQ-06 — Suppression de compte et RGPD :** LORSQUE le joueur supprime son compte, l'API doit effacer ses données ; le tiroir expose « Mentions légales & Confidentialité » hors partie.
- **E02-REQ-11 (OKR-4) — Mesure compte et contre-métrique :** LORSQUE le tiroir Profil se ferme ou qu'une session démarre, la télémétrie doit enregistrer `auth_state` et `auth_drawer_dismissed` (`OKR-4`).

## Invariants & Boundaries

- Binding invariants: `INV-1` (Gratuité totale), `INV-2` (Accès invité sans friction), `INV-7` (Anonymisation avant ouverture publique).
- Must not change: aucun mur de connexion, aucun `ports:` hôte sur `cdi-db`, aucune réutilisation de base d'un autre projet Netcup, aucun bouton Profil actif en partie plein écran (`E03`/`E04`).

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E02-REQ-01 | Inspection `docker-compose.yml` + démarrage stack | `cdi-db` sain sur `cdi_internal`, 0 `ports:`, `192m`, `cpus:`, migrations Drizzle passées | Revue config + Docker CLI |
| E02-REQ-02 | `cdi-db` arrêté puis requêtes `E01` et `/api/profile/*` | `E01` reste `200`, routes Profil dégradées en enveloppe JSON propre | Test négatif intégration |
| E02-REQ-03 / 04 | Ouverture tiroir Profil, échec OAuth simulé, retour `returnTo` | « Continuer en Invité » actif ; échec affiche message canonique ; succès restaure `returnTo` | Test UI / API |
| E02-REQ-05 | Édition pseudo/avatar puis déconnexion | Données persistées en base ; cache profil/favoris local purgé après déconnexion | Tests API + UI |
| E02-REQ-06 | Suppression de compte + ouverture RGPD | Compte et lignes liées effacés en base ; page « Mentions légales & Confidentialité » lisible | Tests API + UI |
| E02-REQ-11 | Fermeture tiroir Profil sans connexion + démarrage session | `auth_drawer_dismissed` et `auth_state` (`guest`/`connecte`) envoyés à la télémétrie | Test `Vitest` |

Verify: Un joueur ouvre le tiroir Profil, se connecte via Google (mock en dev/CI ou clé locale) ou continue en Invité, change son pseudo/avatar, se déconnecte (cache local purgé) et supprime son compte ; `E01` reste utilisable si `cdi-db` est arrêté.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/tickets/epic-comptes-personnage-historique/epic-comptes-personnage-historique.md`, section Requirements
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`, section Composants
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#architecture-de-linformation`
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#parcours-clés`
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, AD-4, AD-7 et AD-9
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Carte des épiques (E02)

## Notes

- Decision: [2026-12-21] V1 limitée à **Google OAuth + Invité uniquement** (`postfix` absent sur l'hôte) ; aucun écran e-mail/mot de passe ni reset mdp en V1.
- Clés Google OAuth (`pdg-cdi`) déjà présentes dans `/home/boule/cdi/.env` (local hors Git) — jamais commitées ni affichées.
