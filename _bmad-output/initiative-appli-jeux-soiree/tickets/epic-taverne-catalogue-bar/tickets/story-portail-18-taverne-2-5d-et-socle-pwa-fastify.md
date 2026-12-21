---
id: 1
type: story
title: "Portail 18+, Taverne 2.5D et socle PWA Fastify"
parent: "epic-taverne-catalogue-bar"
covers: ["E01-REQ-01", "E01-REQ-02", "E01-REQ-03", "E01-REQ-04", "E01-REQ-05", "E01-REQ-06"]
okrs: ["OKR-1"]
invariants: ["INV-1", "INV-2", "INV-3", "INV-6"]
context:
  - "_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md"
  - "_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md"
  - "_bmad-output/design-direction-appli-jeux-soiree/mockups/taverne-vivante-cel-shading.html"
  - "_bmad-output/design-direction-appli-jeux-soiree/mockups/taverne-cel-shading-scene.jpg"
  - "_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html"
  - "_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md"
after: []
refined: true
hitl: false
risk: high
---

# Portail 18+, Taverne 2.5D et socle PWA Fastify

## Description

Après validation de la compilation croisée du monorepo (tâche 0), un invité ouvre la PWA servie par Fastify, passe le portail `18+` en conservant une éventuelle route `/room/:code` et accède au QG Taverne 2.5D (3 zones, WebP local, HUD, dock 1 tap). Livre le shell, le wrapper `storage` et l'asset WebP consommés par `S2` et `S3`.

## Requirements

- **E01-REQ-01 — Porte technique monorepo :** LORSQUE la tâche 0 démarre, le monorepo doit compiler ensemble `apps/web`, `apps/server`, `packages/shared`, Workbox, Drizzle, Zod et Better Auth.
- **E01-REQ-02 — Portail majeur 18+ :** LORSQUE le visiteur ouvre la PWA sans accord `18+`, le client doit afficher le portail bloquant avec mention sanitaire légale et wrapper `storage`.
- **E01-REQ-03 — Lien profond QR après 18+ :** LORSQUE le visiteur valide « J'ai 18 ans — Entrer », la PWA doit ouvrir directement sa destination initiale (`/room/:code` ou QG) sans nouveau scan.
- **E01-REQ-04 — Refus moins de 18 ans :** SI le visiteur sélectionne « Moins de 18 ans », ALORS la PWA doit afficher un écran neutre avec retour discret sans persister le refus.
- **E01-REQ-05 — Taverne 2.5D et accès 1 tap :** LORSQUE le QG s'ouvre, la PWA doit afficher la scène 3 zones, le HUD invité et le dock bas 1 tap avec polices locales.
- **E01-REQ-05.1 — Accessibilité et responsive Taverne :** Le client doit respecter `prefers-reduced-motion`, la colonne `480px`, les cibles `48px`/`44px`, `role="dialog"` et `aria-modal="true"` sur le portail.
- **E01-REQ-06 — Routage SPA Fastify :** LORSQUE le serveur démarre, Fastify doit valider `.env` par Zod, activer `trustProxy` et servir le fallback SPA hors `/api/*` et `/socket.io/*`.
- **E01-REQ-06.1 — Politique de cache HTTP :** Fastify doit servir `/assets/*` en `immutable` et `index.html`, `manifest.webmanifest`, `sw.js` en `no-cache`.
- **E01-REQ-06.2 — Arrêt sur `.env` invalide :** SI une variable d'environnement échoue au schéma Zod, ALORS le serveur doit s'arrêter immédiatement avec un code non nul.

## Invariants & Boundaries

- Binding invariants: `INV-1` (Gratuité totale), `INV-2` (Accès invité sans friction), `INV-3` (Accès rapide 1 tap), `INV-6` (Avertissement majeur).
- Must not change: aucune dépendance CDN (polices `.woff2` locales uniquement), aucun emoji système (icônes SVG `2.4px`), aucun mur de connexion.

## Verification

| Case / ID | Input / Condition | Expected Observable Output | Check Method |
| --- | --- | --- | --- |
| E01-REQ-01 | Squelette monorepo tâche 0 | Compilation croisée et build réussis (ou repli LTS documenté) | Build CLI `pnpm build` |
| E01-REQ-02 / 03 | Première visite sur `/` puis `/room/ABCD` (et `localStorage` bloqué) | Portail `18+` bloquant (tap extérieur/Retour ignorés), repli `storage` actif ; validation ouvre `/` puis `/room/ABCD` | Test navigateur mobile |
| E01-REQ-04 | Clic sur « Moins de 18 ans » puis rechargement | Écran neutre sans lien jeu/Bar, retour discret disponible, refus non persisté | Test navigateur |
| E01-REQ-05 / 05.1 | QG ouvert sur `375×667`, `430×932` et `1024px` | 3 zones lisibles sans collision, dock 1 tap, WebP local, 0 requête CDN | Audit réseau + visuel |
| E01-REQ-06 / 06.1 | `GET /room/ABCD`, `/api/unknown`, `/socket.io/*`, `/assets/*` | SPA `200` sur `/room/ABCD`, non-HTML sur `/api/*` et `/socket.io/*`, `trustProxy` actif, bons en-têtes `Cache-Control` | Test HTTP / `Vitest` |
| E01-REQ-06.2 | Démarrage serveur avec variable `.env` manquante/invalide | Processus terminé avec code non nul et erreur Zod explicite | Test négatif CLI |

Verify: Sur l'app dev locale, ouvrir `/` et `/room/ABCD` affiche le portail `18+`, le refus reste réversible sans persistance, la validation ouvre la destination initiale, le QG s'affiche avec polices locales et `/api/*` reste exclu du fallback SPA.

## References

- parent — `_bmad-output/initiative-appli-jeux-soiree/tickets/epic-taverne-catalogue-bar/epic-taverne-catalogue-bar.md`, section Requirements
- design — `_bmad-output/ux-system-appli-jeux-soiree/DESIGN.md`, sections Couleurs, Typographie, Mise en page, Élévation et profondeur et Composants
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#architecture-de-linformation`
- design — `_bmad-output/ux-system-appli-jeux-soiree/EXPERIENCE.md#patrons-détats`
- design — `_bmad-output/design-direction-appli-jeux-soiree/mockups/taverne-vivante-cel-shading.html`
- design — `_bmad-output/design-direction-appli-jeux-soiree/mockups/taverne-cel-shading-scene.jpg`
- design — `_bmad-output/ux-system-appli-jeux-soiree/mockups/etats-limites.html`
- architecture — `_bmad-output/arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md`, AD-1, AD-3, Conventions de cohérence et Stack (tâche 0)

## Notes

- Vérification supplémentaire (risque `high` / `plan_checkpoint = true`) : avant de lever le checkpoint du plan d'exécution, valider un smoke-build complet (`pnpm build` + démarrage serveur en mode production local) et consigner dans le tableau `Stack` de `arch-spine` tout repli de version LTS rendu nécessaire par des `peerDependencies`.
- Asset provisoire : convertir localement `taverne-cel-shading-scene.jpg` en WebP léger embarqué pour la scène Taverne (réutilisé et pré-caché par `S3`), en attendant la charte finale (`OQ-4`).
- Wrapper `storage` tolérant aux pannes (`localStorage` → `sessionStorage` → mémoire) : posé ici pour `ST-1` et réutilisé par `S2`, `S3`, `E02`, `E03` et `E04`.
