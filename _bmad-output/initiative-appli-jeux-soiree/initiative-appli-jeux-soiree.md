---
type: initiative
title: "Appli de jeux de soirée — La Taverne (PWA)"
okrs: ["OKR-1", "OKR-2", "OKR-3", "OKR-4"]
sources:
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
  - "_bmad-output/design-direction-appli-jeux-soiree/design-direction-appli-jeux-soiree.md"
companions:
  - "_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/ux-system-appli-jeux-soiree.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
risk: high
---

# Appli de jeux de soirée — La Taverne (PWA)

## Description

Livrer la PWA mobile gratuite **La Taverne** (Cats Drink Industries) en monolithe modulaire TypeScript (React/Vite + Fastify/Better Auth/Socket.IO + PostgreSQL 18) déployée sur le serveur Netcup derrière Caddy (`https://cdi.bouletech.com`, `0 €/mois` en V1). Dès la première vraie soirée test entre amis, la bande remplace Discord et les applis payantes grâce à une Taverne clandestine 2.5D illustrée, les 30 règles maison (`Souka / India / Nico`), Le Bar, 6 jeux phares locaux sur 1 téléphone et **Le 99** en multijoueur synchronisé par QR code, avec comptes optionnels et socle prêt pour une ouverture publique ultérieure.

## Outcome

La bande remplace Discord et les applications payantes dès la première soirée test en lançant les 30 jeux maison, Le Bar et **Le 99** en multi QR depuis une PWA gratuite sans compte obligatoire en ≤ 15 s (`OKR-1`, `OKR-2`).

## OKRs

| ID | Measure | Baseline | Passable | Good | Excellent | How Measured | Owning Children |
| --- | --- | --- | --- | --- | --- | --- | --- |
| OKR-1 | Vitesse d'accès au jeu (ouverture lien/QR → lancement règle ou partie locale) | > 60 s (recherche Discord ou installation d'app) | ≤ 30 s | ≤ 15 s | ≤ 8 s (PWA en cache) | Chronométrage terrain + événements `session_start -> game_launch` (tamponnés hors-ligne), lus après soirée test | `E01`, `E03` |
| OKR-2 | Adoption sur une vraie soirée (part des jeux lancés via la PWA plutôt que Discord) | 0 % | ≥ 50 % des parties de la soirée | ≥ 80 % des parties (dont ≥ 1 partie complète du **99** en multi QR) | 100 % sur 3 soirées d'affilée sans retour au Discord | Débrief terrain + événements `game_launch`, `local_game_finish` et `room_finish` après soirée test | `E01`, `E03`, `E04` |
| OKR-3 | Fiabilité du salon QR code (part des parties **Le 99** terminées sans crash ni blocage réseau) | N/A | ≥ 80 % avec reconnexion auto | ≥ 95 % avec reconnexion < 5 s et 0 désynchro de tour | ≥ 99 % même en 4G instable | Journal d'erreurs serveur de salon + `room_reconnect` / `room_finish` + débrief fin de soirée | `E04` |
| OKR-4 | Utilité du compte optionnel (part des joueurs de la bande connectés à la 2e soirée) | 0 % | ≥ 30 % sans bloquer aucun invité | ≥ 60 % | ≥ 80 % | Comptage `auth_state` (`connecte` vs `guest`) sur ≥ 30 jours pour comparer 2 à 3 soirées consécutives | `E02` |

- **Contre-métrique — Zéro abandon sur l'écran de connexion (`E02`) :** protège `OKR-1` et `OKR-4` ; aucun joueur invité ne quitte la PWA à cause d'une demande de connexion bloquante (suivi via `auth_drawer_dismissed` vs abandons de session).
- **Contre-métrique — Légèreté de la Taverne 2.5D (`E01`) :** protège `OKR-1` ; le décor illustré ne ralentit ni le chargement sur mobile 4G ni l'accès rapide en 1 tap.

## Capabilities

| ID | Capability / Workstream | Owning Children | OKRs Moved |
| --- | --- | --- | --- |
| CAP-1 | Taverne 2.5D & accès rapide 1 tap (décor 3 zones, caricatures, portail majeur `18+`, socle Docker/Caddy et télémétrie OKR) | `E01` | `OKR-1`, `OKR-2` |
| CAP-2 | Catalogue complet des 30 règles & Le Bar (variantes `Souka / India / Nico`, recherche normalisée, garde-fou `INV-7` et recettes cocktails) | `E01` | `OKR-1`, `OKR-2` |
| CAP-3 | Identité optionnelle & continuité joueur (compte jeu / Google, mode invité, personnage personnalisé, favoris, historique, file hors-ligne et RGPD) | `E02` | `OKR-4` |
| CAP-4 | Jeux arbitrés sur 1 téléphone (moteur local hors-ligne + 6 jeux phares V1 : Kinito, Wizz Wazz Wouzz, Jeu des duels, Précho, Chiffou-doigts (et v2), Finito) | `E03` | `OKR-1`, `OKR-2` |
| CAP-5 | Multijoueur synchronisé par QR code (salon temps réel autoritatif, reconnexion `< 5 s`, mains privées et **Le 99**) | `E04` | `OKR-2`, `OKR-3` |

## Invariants

- **INV-1 — Gratuité totale :** La PWA doit ouvrir tous les jeux, modes et recettes de cocktails sans paiement ni mur payant.
- **INV-2 — Accès invité sans friction :** La PWA doit permettre de lire les règles, jouer en local ou rejoindre un salon QR sans compte.
- **INV-3 — Accès rapide 1 tap :** La PWA doit afficher un accès en 1 tap vers les jeux et respecter le seuil Passable d'`OKR-1`.
- **INV-4 — Confidentialité des mains cachées :** SI un jeu distribue des cartes privées, ALORS le serveur de salon ne doit jamais les envoyer aux autres joueurs avant révélation.
- **INV-5 — Résilience réseau en salon :** SI un joueur coupe en multijoueur, ALORS le serveur de salon doit conserver sa main et son tour 120 s avec relais hôte automatique.
- **INV-6 — Avertissement majeur :** La PWA doit afficher le portail 18+ et la mention « L'abus d'alcool est dangereux pour la santé, à consommer avec modération. » avant accès.
- **INV-7 — Anonymisation avant ouverture publique :** SI le contenu passe en public, ALORS la PWA doit exclure tout nom civil du catalogue, variantes, recettes, slugs, textes `E03` et avatars.

## Done when

- Un invité ouvre `https://cdi.bouletech.com` sur mobile 4G (et hors-ligne après premier chargement, `ST-3`), valide le portail `18+` (`INV-6`), accède en 1 tap (`INV-3`) aux 30 fiches de règles (`Souka / India / Nico`) et au Bar en ≤ 15 s (`OKR-1` Bon, `INV-1`, `INV-2`).
- Lors d'une vraie soirée test, ≥ 80 % des parties passent par la PWA dont au moins 1 partie complète du **99** en multi QR avec ≥ 3 amis (`OKR-2` Bon, `E03`, `E04`) et ≥ 95 % des salons QR se terminent sans blocage avec reconnexion `< 5 s` (`OKR-3` Bon, `INV-4`, `INV-5`).
- La suite `Vitest` passe sans erreur sur les règles pures, la recherche normalisée (`ST-2`), le contrôle automatisé `INV-7` (`AD-8`) et la machine à états **Le 99** (`INV-4`, `INV-5`, `AD-5`, `AD-6`).
- L'audit PWA hors-ligne confirme le pré-cache des polices locales `.woff2`, de la Taverne WebP, des 30 règles, du Bar, des 6 jeux `E03` et le traitement propre de `/room/:code` hors-ligne.
- Sur 2 à 3 soirées consécutives (≥ 30 jours), la télémétrie `POST /api/telemetry` mesure `OKR-1` à `OKR-4` et les contre-métriques, avec ≥ 30 % des joueurs habitués connectés (`OKR-4` Passable ; cible `≥ 60 %` Bon) et zéro abandon dû à la connexion.

## Boundaries

- Non-goal: Application native iOS / Android ou vraie 3D lourde.
- Non-goal: Modèle payant, abonnement ou mur payant (`INV-1`).
- Non-goal: Restriction exclusive à 1 seul téléphone partagé.
- Non-goal: Éditeur de jeux in-app ou classement mondial de joueurs.
- Non-goal: Décor « ferme de jour » ou lancement tout-ou-rien codant 100 % des 30 jeux avant une première soirée test.
- Non-goal: Ouverture au grand public V2 (différée jusqu'à validation sur vraie soirée test, purge complète `INV-7`, accords écrits `OQ-4` et seuils de capacité `OQ-5`).
- Non-goal: Extension du mode « tout sur le téléphone » aux 23 autres jeux du catalogue (ajout manuel progressif ~1 h/jeu après les soirées test).
- Touch point: Caddy reverse proxy (`/home/boule/docker/caddy/Caddyfile` sur `caddy_net`) — terminaison TLS `https://cdi.bouletech.com` et proxy WebSocket sans port hôte ; owner: `E01`.
- Touch point: Archive Discord locale (`_bmad-output/backup-discord-jeux.md`, lecture seule hors Git) — export manuel des 30 règles ; owner: `E01`.
- Touch point: Liste noire locale de noms civils (hors Git, `AD-8` / `INV-7`) — source du test `Vitest` `PUBLIC_RELEASE=true` couvrant catalogue, variantes, recettes, slugs, textes `E03` et avatars ; owner: `E01` (étendue à `E02` / `E03`).
- Touch point: Google OAuth — jeton d'identité optionnel pour la connexion Google ; owner: `E02`.
- Touch point: Service mail hôte (`postfix`, optionnel) — réinitialisation de mot de passe (repli Google OAuth + invité si absent) ; owner: `E02`.
- Touch point: Sauvegarde hôte PostgreSQL (timer `systemd` / cron `pg_dump` vers `/home/boule/backups/cdi/`) — sauvegarde quotidienne compressée de `cdi-db` (rétention 14 jours) ; owner: `E02`.

## References

- prd — `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`, sections OKRs, Invariants, Matrice des capacités et Carte des épiques
- ux-system — `_bmad-output/ux-system-appli-jeux-soiree/ux-system-appli-jeux-soiree.md`
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`
- experience — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md`, sections Architecture de l'information, Patrons d'états (`ST-1`–`ST-5`) et Hypothèses retenues (`H-1`–`H-7`)
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, sections Décisions `AD-1`–`AD-9`, Stack et Index des contrats
- design-direction — `_bmad-output/design-direction-appli-jeux-soiree/design-direction-appli-jeux-soiree.md`

## Notes

- Decision: [2026-12-21] **Nom définitif de la PWA** — « La Taverne » confirmé pour la V1 (remplace la question ouverte correspondante).
- Decision: [2026-12-21] **OQ-1 (démarrage `E01`)** — lancement d'`E01` sans recettes de cocktails avec l'état vide prévu « L'ardoise du Bar arrive bientôt. » ; ajout ultérieur dès réception des recettes.
- Open question: **OQ-2 — Fiches Discord incomplètes** : corriger le doublon d'étiquette *India* sur *Dutch* et confirmer la rédaction de *Le dealeur (Nico)* et *Pyramide de l'ivresse (bluff)* (propriétaire : créateur, pendant `E01`).
- Decision: [2026-12-21] **OQ-3 — Score cumulé masqué dans Le 99** — le total cumulé reste masqué côté joueur pour préserver l'erreur de calcul à voix haute ; le serveur conserve l'état canonique caché pour arbitrer `99` précis, dépassement `> 99`, recyclage de la défausse et contestation.
- Open question: **OQ-4 — Caricatures & droit à l'image** : confirmer la charte IA unique (Taverne + avatars), recueillir l'accord écrit de droit à l'image de chaque ami caricaturé et valider l'usage public de `Souka / India / Nico` (propriétaire : créateur, charte avant assets finaux `E01`, accords avant V2 publique).
- Open question: **OQ-5 — Capacité publique V2** : fixer les seuils quantifiés sur Netcup (max connexions WebSocket simultanées, quotas `cpus:` / `mem_limit`) et le critère de migration hors serveur partagé ou vers un adaptateur Redis Socket.IO (propriétaire : architecte + créateur, avant passage public V2).
- Decision: [2026-12-21] **Identifiants Google OAuth & `postfix` (`E02`)** — client Google OAuth créé (`pdg-cdi`, enregistré dans `.env` local hors Git) ; `postfix` absent sur l'hôte → V1 `E02` limitée à **Google OAuth + Invité uniquement** (conforme PRD et `AD-4`, zéro mot de passe orphelin).
- Decision: [2026-12-21] **Raffinage continu `E02`–`E04`** — `E02`, `E03` et `E04` sont raffinés directement (sans `prd-epic`/`ux-epic`/`arch-epic`) avec leurs 6 stories approuvées (`2.1` à `4.2`) pour permettre l'enchaînement continu par Amelia (`/bmad-agent-dev` + `/goal`).
- Assumption: Enjeu V1 entre amis en vraies soirées test (`0 €/mois` sur le serveur Netcup existant derrière Caddy) avec socle prêt pour une ouverture publique gratuite ultérieure (source : PRD + `arch-spine`).
- Assumption: Hypothèses UX par défaut `H-1` à `H-7` approuvées en bloc dans `EXPERIENCE.md` (repères Taverne visibles, colonne mobile `480px`, accord `18+` durable, grâce hôte `25 s`, aucun mode « garder la main ouverte », pose à une main sur *Le 99*, socle ARIA pragmatique) — révisables au cadrage de chaque épique.
- Decision: [2026-12-21] Choix 1-A — `E03` et `E04` dépendent d'`E02` (contrat `packages/shared/src/contracts/session.ts` et file hors-ligne livrés une seule fois par `E02` ; option 1-B écartée).
- Decision: [2026-12-21] Choix 2-A — `E01` déploie `cdi-app` seul avec télémétrie en export JSON rotatif (`>= 30` jours) ; `E02` ajoute `cdi-db`, Drizzle ORM et le timer `pg_dump` (option 2-B écartée).
- Decision: [2026-12-21] Choix 3-Oui — `E01` embarque le socle partagé anti-collision `E03`/`E04` (wrapper `storage`, slot CTA Fiche Jeu, coquille partie plein écran avec gel du reload SW et confirmation de sortie 1 tap, primitive *hold-to-reveal* `ST-5`) pour paralléliser `E03` et `E04`.
- Decision: [2026-12-21] **Exécution continue** — `plan_checkpoint` retiré sur `1.1` ; les étapes hôte `hitl` (`Caddyfile`, `pg_dump`, test mobile 4G) sont regroupées en checklist finale.
