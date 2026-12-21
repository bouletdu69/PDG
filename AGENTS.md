<!-- bmad:context -->
<!-- Vérifié le 2026-12-21 sur cfc790a. Géré par bmad-project-context ; les modifications à l'intérieur de ce bloc sont remplacées au refresh. Placez hors des balises tout ce que vous voulez préserver. -->

## cdi — La Taverne

Monorepo greenfield de la PWA mobile de jeux de soirée et cocktails maison *La Taverne* (Cats Drink Industries), déployée en monolithe modulaire TypeScript (React/Vite + Fastify/Better Auth/Socket.IO + PostgreSQL 18) sur un hôte Netcup partagé derrière Caddy (`https://cdi.bouletech.com`). Aucun code applicatif n'existe encore ; la planification normative vit dans `_bmad-output/` (sauf `_bmad-output/backup-discord-jeux.md`, local uniquement et hors Git).

## Politique

- Ne jamais pousser sur `main` ; créer une branche au nom simple et court, tester en direct en dev sur l'hôte, puis ouvrir une MR revue et testée par un autre agent avant merge et déploiement en prod.
- Ne jamais commiter ni exposer sur le web de token, secret, `.env`, liste noire `INV-7` ou `_bmad-output/backup-discord-jeux.md` ; versionner uniquement `.env.example` et valider l'environnement au démarrage via Zod.
- Appliquer le security by design : valider toute entrée HTTP et Socket.IO par schémas Zod partagés, limiter le débit sur les routes publiques et projeter uniquement la main privée du socket destinataire (`INV-4`), jamais celles des autres joueurs.
- Ne jamais déclarer `ports:` sur l'hôte dans Docker Compose (contournement UFW) ; raccorder uniquement `cdi-app` au réseau `caddy_net` et confiner `cdi-db` sur `cdi_internal` (`internal: true`).
- Ne jamais réutiliser les bases ni services des autres projets du Netcup (`supabase_db_GoonMap`, `rs-skinbot-db-1`, `pelican-db`) ; utiliser exclusivement la base dédiée `cdi-db`.
- Ne jamais redéployer ni redémarrer `cdi-app` en prod pendant une partie en cours (l'état des salons QR vit en mémoire et serait perdu) ; déployer uniquement hors partie.
- Limiter la documentation Git au `README.md` racine ; ne pas multiplier les fichiers de documentation annexes.

## Où trouver quoi

- Avant tout travail d'architecture, de stack, de déploiement Caddy/Docker ou de contrats : lire `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`.
- Avant toute décision de périmètre, d'invariants (`INV-1` à `INV-7`) ou de données métier : lire `_bmad-output/prd-appli-jeux-soiree/prd-appli-jeux-soiree.md`.
- Avant de créer ou modifier l'UI, les tokens Tailwind, la microcopy ou les états limites (`ST-1` à `ST-5`) : lire `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md` et `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md` (qui prévalent sur tout prototype).
- Source brute des 30 jeux : `_bmad-output/backup-discord-jeux.md` (lecture seule locale, ne jamais commiter ni exposer les noms civils en mode public).

## Exécution et vérification

- Versions cibles déclarées : Node.js `26.x` (`node:26-alpine`), pnpm `12.x` via Corepack, PostgreSQL `18-alpine`, Vitest `5.1.x`, Docker Compose (`v5.5.0` sur l'hôte) — valider la compatibilité du squelette minimal en tâche 0 de `E01` avant de coder une fonctionnalité.
- TODO (greenfield — vérifier au premier `refresh` après création du squelette pnpm/Vite/Fastify) : documenter ici les commandes exactes de démarrage dev isolé, tests `Vitest` (dont `PUBLIC_RELEASE=true`), build multi-stage et déploiement prod si elles dérogent aux scripts standards.
- Après chaque modification, tester en direct sur la branche de la MR dans l'environnement dev local du serveur (sans impacter la prod `cdi.bouletech.com`) avant de soumettre la MR à la revue et au test d'un autre agent.

## Conventions hors standards

- Rédiger l'interface, les messages d'erreur, les conversations et la doc en français ; écrire le code, les routes, les fichiers et les tables SQL en anglais (`snake_case` SQL, `camelCase` TS, `PascalCase` composants).
- Dépendance unidirectionnelle stricte dans l'architecture cible : `apps/web` et `apps/server` dépendent de `packages/shared`, jamais l'inverse ; `apps/web` n'accède jamais directement à `cdi-db` et les modules serveur (`auth-profiles`, `rooms`) communiquent par interface interne sans requêter les tables d'un autre module.
- Accepter le mode `guest` sur tous les jeux locaux et salons QR (`INV-2`), en limitant l'authentification au tiroir Profil sur demande ; garder `E01`, `E03` et `E04` opérationnels même si `cdi-db` tombe et différer l'activation des mises à jour PWA hors partie via un bandeau discret (jamais de `skipWaiting`/reload en pleine partie).
- Ne jamais charger de polices CDN ni d'emojis système dans l'UI ; embarquer les `.woff2` locales et utiliser uniquement des icônes SVG `2.4px` avec les tokens de `DESIGN.md`.
- Exclure `/api/*` et `/socket.io/*` du `navigateFallback` Fastify et Service Worker, et activer `trustProxy: true` dans Fastify pour les cookies `Secure` et callbacks OAuth derrière Caddy.

<!-- /bmad:context -->
