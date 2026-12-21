---
name: "La Taverne (provisoire)"
description: "Système visuel 2D cel-shading nocturne façon jeu mobile illustré (Ankama / Good Pizza / Brawl Stars) pour la PWA de jeux de soirée et cocktails maison."
status: final
updated: "2026-12-21"
sources:
  - "../design-direction-appli-jeux-soiree/design-direction-appli-jeux-soiree.md"
  - "../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
colors:
  ink-outline: '#0E0B14'
  surface-night: '#181423'
  surface-slate: '#241E35'
  surface-slate-hi: '#32294A'
  surface-paper: '#F6EDE0'
  surface-paper-deep: '#E8DAC4'
  surface-felt: '#1B5C3E'
  ink-light: '#FDF7EC'
  ink-muted: '#C8BFDC'
  ink-paper: '#171320'
  ink-paper-soft: '#484058'
  ink-on-amber: '#161002'
  ink-on-copper: '#161002'
  primary-amber: '#FFB800'
  accent-copper: '#C87624'
  diff-souka: '#1B7A48'
  diff-india: '#E08E1B'
  diff-nico: '#C92434'
  white: '#FFFFFF'
typography:
  display:
    fontFamily: '"Nunito", "Trebuchet MS", system-ui, sans-serif'
    fontSize: '22px'
    fontWeight: '900'
    lineHeight: '1.18'
    letterSpacing: '-0.2px'
  title:
    fontFamily: '"Nunito", "Trebuchet MS", system-ui, sans-serif'
    fontSize: '16px'
    fontWeight: '800'
    lineHeight: '1.25'
    letterSpacing: '0.02em'
  body:
    fontFamily: '"DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif'
    fontSize: '15px'
    fontWeight: '500'
    lineHeight: '1.46'
  caption:
    fontFamily: '"DM Sans", system-ui, -apple-system, "Segoe UI", sans-serif'
    fontSize: '14px'
    fontWeight: '500'
    lineHeight: '1.42'
  counter:
    fontFamily: '"JetBrains Mono", ui-monospace, Menlo, monospace'
    fontSize: '12px'
    fontWeight: '700'
    lineHeight: '1.33'
    letterSpacing: '0.3px'
rounded:
  sm: '8px'
  md: '12px'
  lg: '14px'
  xl: '22px'
  full: '9999px'
spacing:
  '1': '4px'
  '2': '8px'
  '3': '12px'
  '4': '16px'
  '5': '20px'
  '6': '24px'
components:
  cta-primary:
    bg: '{colors.primary-amber}'
    text: '{colors.ink-on-amber}'
    border: '{colors.ink-outline}'
    radius: '{rounded.lg}'
  card-game:
    bg: '{colors.surface-paper}'
    text: '{colors.ink-paper}'
    subtext: '{colors.ink-paper-soft}'
    border: '{colors.ink-outline}'
    radius: '{rounded.lg}'
  card-bar:
    bg: '{colors.surface-night}'
    title: '{colors.primary-amber}'
    text: '{colors.ink-light}'
    border: '{colors.ink-outline}'
    radius: '{rounded.lg}'
  modal-drawer:
    bg: '{colors.surface-slate}'
    headerBg: '{colors.surface-slate-hi}'
    text: '{colors.ink-light}'
    border: '{colors.ink-outline}'
    radius: '{rounded.xl}'
  badge-souka:
    bg: '{colors.diff-souka}'
    text: '{colors.white}'
    border: '{colors.ink-outline}'
    radius: '{rounded.md}'
  badge-india:
    bg: '{colors.diff-india}'
    text: '{colors.ink-on-amber}'
    border: '{colors.ink-outline}'
    radius: '{rounded.md}'
  badge-nico:
    bg: '{colors.diff-nico}'
    text: '{colors.white}'
    border: '{colors.ink-outline}'
    radius: '{rounded.md}'
  felt-tray:
    bg: '{colors.surface-felt}'
    text: '{colors.ink-light}'
    cardBackBg: '{colors.surface-slate}'
    cardBackAccent: '{colors.primary-amber}'
    border: '{colors.ink-outline}'
    radius: '{rounded.lg}'
  banner-status:
    bg: '{colors.surface-slate-hi}'
    text: '{colors.ink-light}'
    accentOffline: '{colors.diff-india}'
    accentAlert: '{colors.diff-nico}'
    accentOk: '{colors.diff-souka}'
    border: '{colors.ink-outline}'
    radius: '{rounded.md}'
  gate-18:
    bg: '{colors.surface-night}'
    cardBg: '{colors.surface-slate}'
    badgeBg: '{colors.diff-nico}'
    badgeText: '{colors.white}'
    border: '{colors.ink-outline}'
    radius: '{rounded.xl}'
---

## Marque et style

**La Taverne** *(nom provisoire)* est une PWA mobile de jeux d'alcool au ton assumé « hard » et de recettes de cocktails maison. Elle refuse catégoriquement l'esthétique « appli web vibe-codée » (grilles de cartes sombres génériques + emojis) et le rendu « peinture fantasy dorée cireuse IA ».

Son identité assume un vrai langage de **jeu mobile illustré 2D en cel-shading** (ADN *Ankama / Dofus × Good Pizza, Great Pizza × Brawl Stars*) : une taverne clandestine isométrique nocturne habitée par les caricatures de la bande, des aplats francs, des contours d'encre maîtrisés, des boutons mécaniques qui s'enfoncent sous le pouce et des **mini-animations d'ambiance sobres** (feu de cheminée, lanternes, micro-animations au repos des personnages) sans jamais surcharger la lecture ni la 4G.

## Couleurs

Chaque couple texte/fond a un rôle unique et un contraste mesuré ≥ 5,35:1 (WCAG AA largement dépassé pour la lecture nocturne à 2 h du matin) :

- **Nuit Taverne (`{colors.surface-night}`)** & **Ardoise HUD (`{colors.surface-slate}` / `{colors.surface-slate-hi}`)** : fond sombre principal et panneaux de navigation. Contraste avec `{colors.ink-light}` : `16.93:1` et `15.01:1`.
- **Encre contour (`{colors.ink-outline}`)** : réservé exclusivement aux contours de `2.5px` à `3px` et aux ombres dures décalées à 45°.
- **Papier Carte (`{colors.surface-paper}` / `{colors.surface-paper-deep}`)** : réservé aux fiches/cartes de jeux cliquables et aux faces de cartes à jouer (jamais en fond plein écran éblouissant). Contraste avec `{colors.ink-paper}` : `15.74:1`.
- **Feutre Table (`{colors.surface-felt}`)** : réservé aux zones de plateau de cartes/dés (ex. main cachée du *99*). Contraste avec `{colors.ink-light}` : `7.44:1`.
- **Or Action (`{colors.primary-amber}`)** : couleur d'action principale unique (`{totalCount} Jeux`, `Créer un salon QR`, filtre actif). Contraste avec `{colors.ink-on-amber}` : `10.92:1`.
- **Cuivre Bar (`{colors.accent-copper}`)** : repère de la zone *Le Bar* avec texte sombre `{colors.ink-on-copper}` (`5.48:1`, WCAG AA — jamais de texte blanc dessus) et contraste non-texte `4.63:1` sur `{colors.surface-slate}`.
- **Échelle de difficulté et sémantique d'état :**
  - **Souka / Connecté (`{colors.diff-souka}`)** avec texte `{colors.white}` (`5.35:1`).
  - **India / Hors-ligne & Reconnexion (`{colors.diff-india}`)** avec texte `{colors.ink-on-amber}` (`7.26:1`).
  - **Nico / Alerte & Sceau `18+` (`{colors.diff-nico}`)** avec texte `{colors.white}` (`5.55:1`), aussi utilisé pour la fermeture destructive.

## Typographie

Trois rôles stricts, auto-hébergés en `.woff2` locaux pré-cachés par Workbox (ex. `@fontsource/nunito`, `@fontsource/dm-sans`, `@fontsource/jetbrains-mono`, zéro appel Google Fonts CDN) :

- **Display (`{typography.display}`)** : `Nunito` Black (`900`), `22px`, `letter-spacing: -0.2px` pour les titres de modales et noms de jeux.
- **Titres & Boutons (`{typography.title}`)** : `Nunito` ExtraBold (`800`), `16px`, capitales légères (`letter-spacing: 0.02em`) sur les boutons mécaniques et titres de cartes pour la personnalité jeu mobile BD.
- **Corps & Règles (`{typography.body}` / `{typography.caption}`)** : `DM Sans` Medium (`500`, graisse `600` réservée aux emphases ponctuelles), corps `15px`, minimum `14px` sur les fiches de règles et sous-titres pour une lecture immédiate en soirée.
- **Compteurs & Badges de mode (`{typography.counter}`)** : `JetBrains Mono` Bold (`700`, `12px` minimum absolu, chiffres tabulaires `tabular-nums`, `letter-spacing: 0.3px`) pour les badges de mode (`Multi QR`, `1 tel`, `Règles`) et les scores de partie (*Le 99*, *Kinito*).

## Mise en page et espacements

Rythme strict sur grille `4px / 8px` (`{spacing.1}` à `{spacing.6}`), mobile-first (`375px–430px` portrait prioritaire) :

- **Accueil Taverne & ancrage des 3 zones :** scène illustrée plein écran (`100dvh`), respect strict des *safe areas* Android/iOS (barre de statut en haut, barre de geste en bas). Les 3 zones tactiles et leurs repères (`Le Bar`, `Table`, `Canapé`) reposent sur un conteneur de scène à repère de coordonnées verrouillé sur le ratio de l'illustration WebP (overlay SVG `viewBox` synchronisé avec `preserveAspectRatio="xMidYMid slice"` ou marges de sécurité garanties dans l'illustration) et sont vérifiés sans collision avec la barre haute ni le dock bas sur `375×667` (avec barre d'adresse navigateur) jusqu'à `430×932`.
- **Adaptativité mobile large, paysage et clavier virtuel :** entre `431px` et `767px`, puis à partir de `768px`, l'interface reste centrée dans une colonne mobile de `480px` maximum sur fond `{colors.surface-night}`. Sur faible hauteur (rotation paysage mobile) ou à l'ouverture du clavier virtuel (notamment iOS Safari), le portail `gate-18` et les tiroirs deviennent défilables (`overflow-y: auto`) et ajustent leur hauteur via `visualViewport` pour qu'aucun bouton principal ni champ de recherche ne soit coupé hors écran.
- **Zone du pouce :** accès rapide permanent 1 tap (`{totalCount} Jeux`) + navigation (`QG` / `Bar`) ancrés dans le tiers inférieur.
- **Cibles tactiles :** minimum `48px` de hauteur sur tous les boutons principaux (`44px` minimum sur les boutons secondaires de la barre haute) et au moins `{spacing.2}` (`8px`) entre deux éléments cliquables.
- **Gestes mobile :** `touch-action: manipulation` et `overscroll-behavior: contain` obligatoires pour éliminer le délai de tap et les rafraîchissements accidentels.

## Élévation et profondeur

Zéro ombre floue diffuse générique façon SaaS : la profondeur repose uniquement sur des **ombres dures en aplat** (`0 4px 0 {colors.ink-outline}` ou `0 5px 0 {colors.ink-outline}`) couplées aux contours `{colors.ink-outline}`.

- **Enfoncement mécanique au tap :** sur pression active (`:active`), le bouton descend de `3px` (`translateY(3px)`) en `80ms ease-out` pendant que son ombre dure passe de `4px` à `1px`, donnant une sensation physique immédiate sans décaler le reste de la mise en page. Les tiroirs entrent en `220ms cubic-bezier(0.2, 0, 0, 1)`.
- **Micro-animations d'ambiance (« vivant sans en faire trop ») :** uniquement dans la scène Taverne (flamme/lueur de cheminée, respiration lente des lanternes, micro-animations au repos subtiles des caricatures de la bande, respiration du chat). Zéro animation sur les textes de règles ; tout se coupe proprement sous `prefers-reduced-motion: reduce`.

## Formes

- `{rounded.sm}` (`8px`) : badges de mode (`Multi QR`, `1 tel`, `Règles`), sceau `18+`.
- `{rounded.md}` (`12px`) : boutons de difficulté (`Souka / India / Nico`), champ de recherche, bandeaux d'état réseau.
- `{rounded.lg}` (`14px`) : cartes de jeux, fiches cocktails, dock bas, CTA principal, plateau feutre.
- `{rounded.xl}` (`22px`) : tiroir/modale de zone, carte du portail `18+`.
- `{rounded.full}` (`9999px`) : repères de zone flottants dans la Taverne.

## Composants

- **Bouton d'action principal (`cta-primary`)** : fond `{colors.primary-amber}`, texte `{colors.ink-on-amber}`, contour `3px {colors.ink-outline}`, ombre dure `5px`, hauteur `52px`.
- **Carte de jeu (`card-game`)** : fond `{colors.surface-paper}` avec grain léger, titre `{typography.title.fontSize}` en `{colors.ink-paper}`, description en `{colors.ink-paper-soft}`, badge de mode à droite (`Multi QR` / `1 tel` / `Règles`), contour `2.5px {colors.ink-outline}`.
- **Fiche cocktail (`card-bar`)** : ardoise nocturne `{colors.surface-night}`, titre `{colors.primary-amber}`, ingrédients en `{colors.ink-light}`, contour `2.5px {colors.ink-outline}`.
- **Tiroir / modale de zone (`modal-drawer`)** : fond `{colors.surface-slate}`, en-tête `{colors.surface-slate-hi}`, texte `{colors.ink-light}`, contour `3px {colors.ink-outline}`, rayon `{rounded.xl}`.
- **Sélecteur de difficulté (`badge-souka` / `badge-india` / `badge-nico`)** : 3 boutons mécaniques côte à côte avec contour lumineux `{colors.ink-light}` sur la variante active.
- **Plateau feutre et main privée (`felt-tray`)** : conteneur `{colors.surface-felt}` texturé tissé, dos de cartes `{colors.surface-slate}` marqués `{colors.primary-amber}` au repos, contour `2.5px {colors.ink-outline}` + geste d'appui maintenu (*hold-to-reveal*).
- **Bandeau d'état réseau / salon (`banner-status`)** : barre compacte `{colors.surface-slate-hi}` cerclée `2.5px {colors.ink-outline}`, pastille `{colors.diff-india}` (hors-ligne / reconnexion), `{colors.diff-nico}` (erreur bloquante) ou `{colors.diff-souka}` (reconnecté).
- **Portail majeur (`gate-18`)** : fond plein écran `{colors.surface-night}` + carte centrale `{colors.surface-slate}` cerclée `3px {colors.ink-outline}`, sceau `{colors.diff-nico}` + CTA `{colors.primary-amber}`.
- **Icônes** : 100 % SVG sur mesure (viewBox `24×24`, trait uniforme `2.4px`, extrémités arrondies).

## À faire et à proscrire

| À faire | À proscrire absolument |
|---|---|
| Utiliser des icônes SVG homogènes (`2.4px`) | Utiliser des emojis système (`🍺`, `🃏`, `🔥`, `📜`) comme icônes UI |
| Garder des aplats cel-shading francs + ombres dures à 45° | Générer une peinture dorée cireuse / moulures fantasy Midjourney |
| Garder les mini-animations subtiles dans le décor uniquement | Animer les blocs de règles ou ajouter des confettis permanents |
| Respecter `48px` min sur les boutons principaux (`44px` sur les boutons secondaires du HUD) et `8px` d'écart sur mobile | Empiler de petites cartes SaaS génériques ou des boutons < 44px |
| Couper les animations d'ambiance sous `prefers-reduced-motion` | Imposer des vidéos lourdes qui pénalisent le chargement 4G |
