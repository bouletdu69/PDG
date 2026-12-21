---
title: "Système UX — La Taverne (PWA jeux de soirée)"
template: ux-system
label: "System UX Design"
version: 1.1.0
category: ux-product
status: final
created: "2026-12-21"
updated: "2026-12-21"
sources:
  - "../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
  - "../design-direction-appli-jeux-soiree/design-direction-appli-jeux-soiree.md"
  - "../backup-discord-jeux.md"
---

# Système UX — La Taverne (PWA jeux de soirée)

Ce dossier regroupe le socle UX commun aux épiques `E01` à `E04` pour la PWA mobile portrait sombre **La Taverne**, structuré en **deux contrats pairs normatifs** :

- **[DESIGN.md](DESIGN.md)** — unique source de vérité visuelle : palette 2D cel-shading auditée WCAG AA, polices locales `.woff2` (`Nunito`, `DM Sans`, `JetBrains Mono`), grille responsive, ombres dures et composants système.
  - *Deltas système intégrés par rapport à la direction visuelle initiale (zéro nouvelle couleur brute) :* `felt-tray` (tapis feutre et dos de cartes), `banner-status` (bandeau réseau / reconnexion) et `gate-18` (portail majeur bloquant).
- **[EXPERIENCE.md](EXPERIENCE.md)** — unique source de vérité comportementale : architecture des 8 surfaces, voix et libellés canoniques, règles de composants, états limites EARS (`ST-1` à `ST-5`), gestes tactiles, socle ARIA, 4 parcours système (`UJ-1` à `UJ-4`) et hypothèses `H-1` à `H-7`.

## Artefacts visuels et règles de priorité

- **Planche interactive des 5 états limites :** [etats-limites.html](mockups/etats-limites.html)
- **Prototype Taverne et 4 surfaces (hérité) :** [taverne-vivante-cel-shading.html](../design-direction-appli-jeux-soiree/mockups/taverne-vivante-cel-shading.html)
- **Règle de priorité :** [DESIGN.md](DESIGN.md) et [EXPERIENCE.md](EXPERIENCE.md) prévalent sur tout prototype ou export externe. Les écrans internes des 6 jeux locaux (`E03`) et de la table complète du *99* (`E04`) relèvent de leurs conceptions d'épique.
- **Questions ouvertes :** le suivi produit (`OQ-1` à `OQ-5`) est centralisé dans [prd-appli-jeux-soiree.md — Décisions différées et risques](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#décisions-différées-et-risques) ; les hypothèses UX par défaut (`H-1` à `H-7`) sont suivies dans [EXPERIENCE.md — Hypothèses retenues](EXPERIENCE.md#hypothèses-retenues).
