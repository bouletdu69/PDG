---
type: epic
title: "E02 — Comptes optionnels, Personnage et Historique"
parent: "initiative-appli-jeux-soiree"
covers: ["CAP-3"]
okrs: ["OKR-4"]
invariants: ["INV-1", "INV-2", "INV-7"]
sources:
  - "_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md"
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
companions:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
after: []
refined: false
risk: medium
---

# E02 — Comptes optionnels, Personnage et Historique

## Description

Ajouter l'infrastructure persistante dédiée (`cdi-db` PostgreSQL 18 Alpine, Drizzle ORM et sauvegarde quotidienne `pg_dump`) et l'authentification optionnelle via le tiroir Profil (compte jeu ou Google OAuth, `Better Auth`), avec personnage caricaturé, jeux favoris épinglés, historique de parties, contrat unique `packages/shared/src/contracts/session.ts`, file de synchronisation hors-ligne et mentions légales RGPD, sans jamais bloquer les joueurs invités.

## Outcome

Un joueur crée un compte ou se connecte via Google depuis le tiroir Profil pour retrouver son personnage, ses favoris et son historique d'une soirée à l'autre (`OKR-4`), tandis qu'un invité accède à toute la PWA sans compte (`INV-2`).

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Stories |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-4 | Utilité du compte optionnel (part des joueurs de la bande connectés à la 2e soirée) | 0 % | ≥ 30 % sans bloquer aucun invité | ≥ 60 % | ≥ 80 % | Comptage `auth_state` (`connecte` vs `guest`) sur ≥ 30 jours pour comparer 2 à 3 soirées consécutives | À définir au raffinage |

- **Contre-métrique — Zéro abandon sur l'écran de connexion :** protège `OKR-1` et `OKR-4` ; aucun joueur invité ne quitte la PWA à cause d'une demande de connexion bloquante (suivi via `auth_drawer_dismissed` vs abandons de session).

## Invariants

- **INV-1 — Gratuité totale :** La PWA doit ouvrir tous les jeux, modes et recettes de cocktails sans paiement ni mur payant.
- **INV-2 — Accès invité sans friction :** La PWA doit permettre de lire les règles, jouer en local ou rejoindre un salon QR sans compte.
- **INV-7 — Anonymisation avant ouverture publique :** SI le contenu passe en public, ALORS la PWA doit exclure tout nom civil du catalogue, variantes, recettes, slugs, textes `E03` et avatars.

## Done when

- Un joueur crée son compte jeu ou se connecte via Google OAuth depuis le tiroir Profil (avec « Continuer en Invité » toujours disponible et zéro mur de connexion, `INV-2`), personnalise son avatar et retrouve ses favoris épinglés en tête de catalogue sans duplication.
- Le cycle de vie complet du compte fonctionne : déconnexion (avec purge du cache profil/favoris local sur téléphone partagé), liaison automatique de compte (*account linking*) sur e-mail vérifié, suppression de compte et de ses données, réinitialisation de mot de passe via `postfix` (ou restriction explicite à Google OAuth + invité si `postfix` absent) et section « Mentions légales & Confidentialité » (RGPD) accessible hors partie.
- Le contrat `packages/shared/src/contracts/session.ts` et la file de synchronisation hors-ligne pour les favoris et fins de partie sont vérifiés par tests API et unitaires (sans dépendre de parties réelles `E03` ou `E04`).
- `cdi-db` (`postgres:18-alpine`, confiné sur `cdi_internal`, `healthcheck` `pg_isready`, migrations `drizzle-kit migrate` avant bind HTTP) et la sauvegarde quotidienne `pg_dump` compressée (`14` jours) sont opérationnels, et `E01` reste pleinement utilisable si `cdi-db` tombe.
- La télémétrie `auth_state` et `auth_drawer_dismissed` est enregistrée pour mesurer `OKR-4` (Passable `≥ 30 %`) et sa contre-métrique sur ≥ 30 jours.

## Boundaries

- Consomme `E01` : socle PWA/Fastify `cdi-app`, catalogue statique typé (`Jeu`), bouton Profil HUD, wrapper `storage` et endpoint `POST /api/telemetry`.
- Fournit à `E03` et `E04` : unique propriétaire de `packages/shared/src/contracts/session.ts`, file de synchronisation hors-ligne (favoris et fins de partie locale), interface interne `auth-profiles` (lecture des profils connectés et archivage des parties `terminee`) et base `cdi-db`.
- Non-goal: Moteurs des 6 jeux locaux (`E03`) et serveur temps réel QR / **Le 99** (`E04`).
- Non-goal: Réutilisation des bases des autres projets Netcup (`supabase_db_GoonMap`, `rs-skinbot-db-1`, `pelican-db`).
- Touch point: Google OAuth — jeton d'identité optionnel pour la connexion Google ; owner: `E02`.
- Touch point: Service mail hôte (`postfix`, optionnel) — réinitialisation de mot de passe (repli Google OAuth + invité si absent) ; owner: `E02`.
- Touch point: Sauvegarde hôte PostgreSQL (timer `systemd` / cron `pg_dump` vers `/home/boule/backups/cdi/`) — sauvegarde quotidienne compressée de `cdi-db` (rétention `14` jours) ; owner: `E02`.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/initiative-appli-jeux-soiree.md`, section Capabilities
- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, section Carte des épiques (E02)
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`
- experience — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md`, sections Architecture de l'information (Tiroir Invité / Profil) et Parcours 4 (`UJ-4`)
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, décisions `AD-3`, `AD-4`, `AD-7`, `AD-9` et Index des contrats

## Notes

- Open question: **Identifiants Google OAuth & `postfix` (`E02`)** : créer le client Google OAuth pour `https://cdi.bouletech.com` (`.env`) et confirmer le branchement `postfix` hôte (sinon restreindre `E02` à Google OAuth + invité) (propriétaire : créateur, au démarrage de `E02`).
- Open question: **OQ-4 — Avatars caricaturés & droit à l'image** : confirmer les avatars statiques sélectionnables (vs téléversement) selon la charte validée et préparer les accords écrits avant ouverture publique V2 (propriétaire : créateur).
- Decision: [2026-12-21] Choix 1-A — `E02` est l'unique propriétaire de `packages/shared/src/contracts/session.ts` et de la file hors-ligne consommés par `E03` et `E04`.
- Decision: [2026-12-21] Choix 2-A — `E02` initialise `cdi-db` (`postgres:18-alpine`), Drizzle ORM et le timer `pg_dump` quotidien (14 jours) ; `E01` reste sur `cdi-app` seul.
