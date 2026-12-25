# La Taverne — PWA de jeux de soirée (`cdi`)

Monolithe modulaire TypeScript de la PWA mobile gratuite **La Taverne** (Cats Drink Industries) : décor 2.5D cel-shading nocturne, catalogue des **25 jeux maison** (`Souka / India / Nico`), **Le Bar** (12 cocktails), **20 jeux** sur 1 téléphone hors-ligne, comptes optionnels Google OAuth + Invité (historique et « Mes stats »), et **Le 99** et **Le rato** en multijoueur synchronisé par QR code avec mains cachées (`INV-4`), score masqué (`OQ-3`) et reconnexion automatique (`INV-5`).

## Architecture monorepo

```text
cdi/
├── apps/
│   ├── web/              # PWA React 19 + Vite 8 + Tailwind v4 + Workbox (E01, E03, UI E02/E04)
│   └── server/           # Fastify 5 + Better Auth + Socket.IO + Drizzle ORM (cdi-app)
├── packages/
│   └── shared/           # Catalogue 25 jeux + Bar, contrats Zod/client-safe, moteurs purs, audit INV-7
├── docker/
│   └── Dockerfile        # Build multi-stage Node 26 Alpine (non-root)
├── deploy/systemd/       # Modèles d'unités systemd pour pg_dump quotidien (14 j)
├── scripts/
│   └── backup-cdi-db.sh  # Sauvegarde compressée gzip + vérification + rotation 14 j
├── docker-compose.yml    # Services cdi-app (caddy_net) + cdi-db (cdi_internal), zéro port hôte
└── .env.example          # Gabarit des variables d'environnement validées par Zod au démarrage
```

Direction des dépendances : `apps/web` et `apps/server` dépendent de `packages/shared`, jamais l'inverse. Les imports côté navigateur passent exclusivement par les exports client-safe de `@cdi/shared` (zéro `zod` ni `node:fs` dans le bundle client).

## Prérequis et configuration

- Node.js `>= 22` en dev local (`node:26-alpine` en conteneur Docker).
- `pnpm@12.30.1`.
- Docker + Docker Compose (`caddy_net` externe existant sur l'hôte).
- Copier `.env.example` vers `.env` (jamais commité) et renseigner les clés requises ; le serveur valide l'environnement par Zod au démarrage et s'arrête avec un code non nul si invalide.

## Commandes

```bash
# Installation
pnpm install

# Build complet (@cdi/shared -> @cdi/server -> @cdi/web)
pnpm build

# Vérification TypeScript
pnpm typecheck

# Suite Vitest complète (catalogue, moteurs purs, INV-4, INV-5, INV-7, API, UI)
pnpm test

# Audit INV-7 en mode ouverture publique (fail-closed si la liste noire manque)
PUBLIC_RELEASE=true INV7_BLACKLIST_PATH=/chemin/hors-git/liste-noire.txt pnpm test

# Serveur de dev web
pnpm dev
```

## Déploiement Docker (Netcup derrière Caddy)

Aucun conteneur ne publie de `ports:` sur l'hôte afin de préserver UFW : seul `cdi-app` rejoint `caddy_net`, tandis que `cdi-db` (`postgres:18-alpine`) reste confiné sur `cdi_internal` (`internal: true`).

```bash
# Valider la configuration sans exposer .env
docker compose config --quiet

# Construire et démarrer (hors partie en cours : les salons QR vivent en mémoire)
docker compose up -d --build
```

- **Quotas :** `cdi-app` (`256m`, `0.50` CPU) et `cdi-db` (`192m`, `0.50` CPU), logs `json-file` rotatifs (`10m` × `3`).
- **Résilience :** `E01` et `E03` (catalogue, Bar, jeux locaux) restent opérationnels hors-ligne et si `cdi-db` est indisponible ; seul `E02` se dégrade proprement (`503 DB_UNAVAILABLE`).
- **Sauvegardes :** `scripts/backup-cdi-db.sh` réalise un `pg_dump | gzip` vers `/home/boule/backups/cdi/` (hors volume Docker, rétention `14` jours) ; modèles d'unités dans `deploy/systemd/`.

## Routage Caddy (hôte)

Ajouter dans `/home/boule/docker/caddy/Caddyfile` puis recharger :

```caddy
cdi.bouletech.com {
    reverse_proxy cdi-app:3000
}
```

```bash
docker exec caddy caddy reload --config /etc/caddy/Caddyfile
```

## Politique de confidentialité et invariants

- **INV-1 / INV-2 :** gratuité totale, accès invité complet sur les jeux locaux et salons QR ; Google OAuth optionnel depuis le tiroir Profil uniquement (hors partie).
- **INV-4 / INV-5 / OQ-3 :** mains privées projetées uniquement au socket destinataire, score cumulé *Le 99* masqué hors contestation, grâce `120 s`, secours hôte `25 s` au tour, relais hôte automatique.
- **INV-6 :** portail `18+` et mention sanitaire légale conservant les liens profonds `/room/:code`.
- **INV-7 :** aucune liste noire civile, aucun `.env` et aucune archive brute Discord dans Git ; blocage automatisé via `PUBLIC_RELEASE=true`.
- **Assets locaux uniquement :** polices `.woff2` auto-hébergées (`@fontsource/*`), illustration WebP locale et icônes SVG `2.4px` (zéro CDN, zéro emoji système).
