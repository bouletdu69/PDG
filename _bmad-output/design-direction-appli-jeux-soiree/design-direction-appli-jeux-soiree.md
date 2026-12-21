---
title: "Direction visuelle — Appli de jeux de soirée (La Taverne)"
template: design-direction
version: 1.1.0
category: ux-strategy
status: final
created: "2026-12-21"
updated: "2026-12-21"
sources:
  - "../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
  - "../forge-appli-jeux-soiree/forge-appli-jeux-soiree.md"
  - "../backup-discord-jeux.md"
---

# Direction visuelle — Appli de jeux de soirée (La Taverne)

## Table des matières

- [Contexte et public](#contexte-et-public)
- [Décryptage des références et inspirations](#décryptage-des-références-et-inspirations)
- [Curseurs de goût](#curseurs-de-goût)
- [Explorations visuelles](#explorations-visuelles)
- [Fondation des tokens](#fondation-des-tokens)
- [Passerelle outils externes](#passerelle-outils-externes)
- [Questions ouvertes](#questions-ouvertes)

## Contexte et public

- **Produit :** PWA mobile gratuite de jeux d'alcool au ton assumé « hard » et de recettes de cocktails maison, habillée en **QG / Taverne clandestine de nuit en 2.5D illustrée** avec les caricatures de la bande (source : [Problème et utilisateurs](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#problème-et-utilisateurs)).
- **Enjeu design :** Les 30 règles existent déjà sur Discord ; la qualité visuelle et la sensation de « vrai jeu mobile de studio » constituent la valeur ajoutée centrale de l'outil.
- **Surfaces clés :** Mobile Android/iOS portrait prioritaire (usage nocturne à une main, 4G variable, accès rapide en 1 tap sous 15 s — [Invariants](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants)) avec 3 zones interactives (*Table de jeu*, *Coin scène / canapé*, *Comptoir à tireuse / Le Bar*).
- **Héritage existant :** Aucun kit de marque préalable ; fondation visuelle centralisée dans [DESIGN.md](../ux-system-appli-jeux-soiree/DESIGN.md) sous le nom provisoire confirmé **« La Taverne »**.

## Décryptage des références et inspirations

| Source | À garder | À rejeter | Pourquoi |
|---|---|---|---|
| [ref-1-iso-taverne-bois.jpg](imports/ref-1-iso-taverne-bois.jpg) & [ref-4-iso-feu-nuit.jpg](imports/ref-4-iso-feu-nuit.jpg) | Vue isométrique 2.5D en coupe de taverne nocturne, foyer chaud contre ombres bleu-violet, personnages vivants dans la salle | Aucun aspect de tableau de bord web empilé | Crée immédiatement un vrai QG explorable façon jeu vidéo |
| [ref-2-cartoon-taverne-violet.jpg](imports/ref-2-cartoon-taverne-violet.jpg) & [ref-3-facade-cheminee-bar.jpg](imports/ref-3-facade-cheminee-bar.jpg) | Lisibilité nette des 3 espaces (bar, table, cheminée), palette nuit violette + feu chaud | — | Confirme la séparation spatiale immédiate sans texte superflu |
| **Vrais jeux Android** (*Ankama / Dofus*, *Good Pizza, Great Pizza*, *Brawl Stars*) | Cel-shading 2D net (contours d'encre maîtrisés, aplats francs, ombres dures à 45°), boutons mécaniques qui s'enfoncent, micro-animations d'ambiance | Peinture huileuse/cireuse IA, dégradés mous | Rendu authentiquement humain, léger en 4G et idéal pour des caricatures de potes |
| **Vraies apps de soirée Android** (*Undercover*, *Plato*, *Wavelength*) | Gestes physiques malins (*maintenir appuyé* pour révéler sa main privée, gobelet tactile), zéro friction invité, cibles ≥ 48 px | Navigation trop austère/minimaliste qui effacerait la Taverne | Ergonomie éprouvée en soirée réelle, à marier avec le décor cel-shading |
| **Rejets des itérations précédentes** ([directions-1.html](.working/directions-1.html), [directions-2.html](.working/directions-2.html), [concept-sheet-le99.jpg](.working/concept-sheet-le99.jpg)) | Structure diégétique des 3 zones + accès 1 tap | Cartes SaaS « vibe coder », emojis système (`🍺`, `🃏`, `🔥`), texture bois/parchemin doré « Midjourney » | Élimine définitivement l'impression d'interface générée par IA |

## Curseurs de goût

- **Densité visuelle (`3 / 5`) :** scène aérée et lisible sur mobile portrait ; tiroirs structurés avec gros blocs tactiles (≥ 48 px) pensés pour une main.
- **Intensité d'animation (`2.5 / 5` — « vivant sans en faire trop ») :** mini-animations sobres dans la scène Taverne (flamme et lueur de foyer, lanternes douces, micro-animations au repos des caricatures de la bande comme mousse/tchin/clin d'œil, chat qui respire) + enfoncement mécanique des boutons (`translateY`) ; zéro mouvement sur les règles à lire, respect strict de `prefers-reduced-motion`, architecture légère en 4G (fond WebP + petits sprites/SVG).

Pour les règles complètes de formes cel-shading, contrastes et anti-patterns verrouillés, consulter l'unique source de vérité [DESIGN.md](../ux-system-appli-jeux-soiree/DESIGN.md).

## Explorations visuelles

Parcours itératif conservé dans `.working/` et livrables retenus promus dans `mockups/` :

- **Explorations de travail (`.working/`) :**
  - Itération 1 rejetée (trop « vibe coder ») : [directions-1.html](.working/directions-1.html)
  - Itération 2 rejetée (HUD CSS + emojis) : [directions-2.html](.working/directions-2.html)
  - Itération 3 rejetée (rendu peinture dorée trop IA) : [concept-home-taverne.jpg](.working/concept-home-taverne.jpg), [concept-sheet-le99.jpg](.working/concept-sheet-le99.jpg)
  - Itération 4 — 3 POC Android (Voie 3 éliminée en navigation, gestes d'appui maintenu (*hold-to-reveal*) gardés pour les parties) : [poc-3-voies-android.html](.working/poc-3-voies-android.html)
  - Itération 5 — Duel illustré 1 vs 2 (**Voie 2 retenue**) : [poc-1-vs-2-pousse.html](.working/poc-1-vs-2-pousse.html)
- **Livrables promus (`mockups/`) :**
  - **Prototype interactif retenu (Voie 2 poussée — Taverne Vivante + 4 écrans complets)** : [taverne-vivante-cel-shading.html](mockups/taverne-vivante-cel-shading.html)
  - **Illustration de référence Taverne 2D cel-shading** : [taverne-cel-shading-scene.jpg](mockups/taverne-cel-shading-scene.jpg)

> **Règle de priorité :** en cas de divergence avec un prototype, un export externe (dont Google Stitch) ou une maquette, [DESIGN.md](../ux-system-appli-jeux-soiree/DESIGN.md) et [EXPERIENCE.md](../ux-system-appli-jeux-soiree/EXPERIENCE.md) font foi.

## Fondation des tokens

L'ensemble des tokens couleurs, contrastes vérifiés WCAG AA (`5,35:1` à `16,93:1`), règles typographiques (`Nunito`, `DM Sans`, `JetBrains Mono`), rayons, espacements et spécifications de composants est centralisé dans l'unique contrat visuel [DESIGN.md](../ux-system-appli-jeux-soiree/DESIGN.md).

## Passerelle outils externes

- **Brief Google Stitch exécuté (archivé) :** [stitch-prompt.txt](imports/stitch/stitch-prompt.txt) *(utilisé avec [taverne-cel-shading-scene.jpg](mockups/taverne-cel-shading-scene.jpg) comme image de référence)*.
- **Export Google Stitch archivé et distillé (`imports/stitch/`) :**
  - [LaTaverneHub.html](imports/stitch/home-hub/LaTaverneHub.html) *(Accueil Taverne + 3 repères + dock bas)*
  - [Les30Jeux.html](imports/stitch/catalog-drawer/Les30Jeux.html) *(Tiroir catalogue + recherche + filtres)*
  - [Le99GameSheet.html](imports/stitch/game-sheet-le-99/Le99GameSheet.html) *(Fiche Le 99 + sélecteur Souka/India/Nico + tapis feutre)*
  - [LeBarCocktails.html](imports/stitch/le-bar-cocktails/LeBarCocktails.html) *(Ardoise Bar + 5 icônes verres SVG)*

**Bilan de distillation vers [DESIGN.md](../ux-system-appli-jeux-soiree/DESIGN.md) et [EXPERIENCE.md](../ux-system-appli-jeux-soiree/EXPERIENCE.md) :**
- **Absorbé dans [DESIGN.md](../ux-system-appli-jeux-soiree/DESIGN.md) :** conformité 100 % hex/typos/icônes SVG (`2.4px`, zéro emoji), couple vérifié `{colors.accent-copper}` / `{colors.ink-on-copper}` (`5.48:1`), échelle typo affinée (`15px` corps / `22px` titre) et timings d'interaction (`press: 80ms ease-out`, `drawer-enter: 220ms cubic-bezier(0.2, 0, 0, 1)`).
- **Écarts métier Stitch à ne pas recopier au dev :** *Kinito* et *Finito* sont jouables sur `1 tel` (seul *Le 99* est `Multi QR` en V1) ; *Précho* appartient à la *Table de jeu* (capsules + dés, pas questions canapé) ; les compteurs (`30 Jeux`, `Tous (30)`, `Sur tel (7)`) doivent être interpolés dynamiquement depuis le catalogue ; les règles du *99* et les 5 cocktails de Stitch sont des contenus provisoires à remplacer par [backup-discord-jeux.md](../backup-discord-jeux.md) et les vraies recettes maison (`OQ-1`).
- **Corrections techniques verrouillées dans [EXPERIENCE.md](../ux-system-appli-jeux-soiree/EXPERIENCE.md) :** remplacement de l'URL image temporaire `lh3.googleusercontent.com` par l'asset local WebP en cache PWA ; ajout de `prefers-reduced-motion`, `touch-action: manipulation` et `overscroll-behavior: contain` ; masquage effectif des cartes au repos tant que le geste « maintenir pour voir la main » n'est pas actif ; couverture de l'avertissement `18+` (`INV-6`), de la recherche vide, du mode hors-ligne / reconnexion salon QR (`INV-5`) et du tiroir invité/compte (`E02`).

## Questions ouvertes

- **Nom définitif de la PWA :** confirmer ou remplacer le nom provisoire « La Taverne » (propriétaire : créateur — à revisiter avant `E01` / identité de marque).
- **Suivi des questions produit (`OQ-1` à `OQ-5`, dont les accords caricatures `OQ-4`) :** centralisé dans [prd-appli-jeux-soiree.md — Décisions différées et risques](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#décisions-différées-et-risques). *(Les repères de zone sont tranchés dans [EXPERIENCE.md — H-1](../ux-system-appli-jeux-soiree/EXPERIENCE.md#hypothèses-retenues) et la stack UI dans [arch-spine-appli-jeux-soiree.md — Stack](../arch-spine-appli-jeux-soiree/arch-spine-appli-jeux-soiree.md#stack).)*
