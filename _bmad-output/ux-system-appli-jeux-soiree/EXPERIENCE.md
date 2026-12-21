---
name: "La Taverne (provisoire)"
status: final
sources:
  - "../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md"
  - "../design-direction-appli-jeux-soiree/design-direction-appli-jeux-soiree.md"
  - "../backup-discord-jeux.md"
  - "DESIGN.md"
updated: "2026-12-21"
---

# La Taverne — Colonne vertébrale UX (EXPERIENCE.md)

## Table des matières

- [Fondation](#fondation)
- [Architecture de l'information](#architecture-de-linformation)
- [Voix et ton microcopy](#voix-et-ton-microcopy)
- [Patrons de composants](#patrons-de-composants)
- [Patrons d'états](#patrons-détats)
- [Primitives d'interaction](#primitives-dinteraction)
- [Socle d'accessibilité](#socle-daccessibilité)
- [Parcours clés](#parcours-clés)
- [Hypothèses retenues](#hypothèses-retenues)

## Fondation

- **Support & contexte :** PWA mobile-first portrait (`375px–430px` prioritaire), mode sombre exclusif, accessible par lien web ou QR code sans passage par les boutiques d'applications ([Gratuité totale `INV-1`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants), [Accès invité sans friction `INV-2`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants)).
- **Contrats pairs :** [DESIGN.md](DESIGN.md) gouverne la couche visuelle (palette 2D cel-shading, typographie, métriques tactiles, ombres dures, SVG `2.4px`, mise en page responsive). Ce document gouverne la navigation, la microcopy, les comportements partagés, les états limites et les parcours transverses entre `E01` et `E04`.
- **Frontière système / épique :** ce contrat verrouille les surfaces partagées, le portail `18+`, la recherche, la résilience 4G/hors-ligne, la reconnexion salon QR et le patron *main masquée*. Les écrans internes propres aux 6 jeux locaux (`E03`) et à la table complète du *99* (`E04`, dont `OQ-3`) relèvent de leurs conceptions d'épique.
- **Règle de priorité :** en cas de divergence avec tout prototype ou export externe (Google Stitch), [DESIGN.md](DESIGN.md) et ce document (`EXPERIENCE.md`) prévalent. Les règles et la répartition des modes proviennent exclusivement du [catalogue Discord](../backup-discord-jeux.md) et du [PRD](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md) *(ex. dans Le 99 : `Roi = 70`, `Dame = sens`, `Valet = ±10`, `As = 1`, `minPlayers = 2`, `maxPlayers = 10`, recyclage automatique de la défausse et plancher à `0` ; Kinito et Finito sont en `1 tel` ; Précho appartient à la Table de jeu)*.
- **Compteurs dynamiques :** tous les libellés incluant un nombre de jeux (`{totalCount} Jeux`, `Tous ({totalCount})`, `Sur tel ({playableCount})`, « Voir les `{totalCount}` jeux ») sont interpolés dynamiquement depuis `packages/shared/src/catalog/` (jamais figés en dur).

## Architecture de l'information

| Surface | Accès depuis | Rôle | Épique |
|---|---|---|---|
| **Portail `18+`** | Ouverture froide (lien ou QR) avant 1re validation | Vérifier la majorité et rappeler la consommation responsable ([`INV-6`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants)) | `E01` |
| **QG — Taverne 2.5D** | Accueil par défaut après `18+`, ou bouton `QG` du dock bas | Scène illustrée 3 zones (*Table de jeu*, *Coin scène / canapé*, *Le Bar*) + accès « Rejoindre avec un code » | `E01` |
| **Tiroir « `{totalCount}` Jeux »** | Bouton central `{totalCount} Jeux` (1 tap, [`INV-3`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants)) ou zone *Table* / *Canapé* | Recherche instantanée, filtres (`Tous ({totalCount})`, `Sur tel ({playableCount})`, `Table`, `Canapé`) et accès aux fiches | `E01` |
| **Fiche Jeu** | Tap sur une carte de jeu dans le tiroir catalogue | Afficher les règles réelles, choisir `Souka / India / Nico` et lancer en `1 tel` ou `Salon QR` (plus « Rejoindre avec un code » sur *Le 99*) | `E01` / `E03` / `E04` |
| **Tiroir « Le Bar »** | Bouton `Bar` du dock bas ou zone *Comptoir à tireuse* | Ardoise sombre des recettes de cocktails maison ([`UJ-3`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#parcours)) | `E01` |
| **Tiroir Invité / Profil** | Bouton haut droit `INVITÉ` ou avatar connecté (hors partie plein écran) | Connexion optionnelle (compte jeu / Google), personnage caricaturé, favoris, historique, déconnexion, suppression de compte et « Mentions légales & Confidentialité » ([`UJ-4`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#parcours)) | `E02` |
| **Partie locale (`1 tel`)** | CTA « Lancer sur 1 tel » sur l'un des 6 jeux phares | Surface plein écran arbitrée sur téléphone partagé (*Kinito*, *Précho*, *Finito*, *Jeu des duels*, *Chiffou-doigts*, *Wizz Wazz Wouzz*) | `E03` |
| **Salon QR & Partie multi** | CTA « Créer un salon QR » (*Le 99*), « Rejoindre avec un code » ou scan d'un QR code | Salle d'attente de partage QR/code + plateau temps réel avec main masquée et suivi réseau | `E04` |

```mermaid
flowchart TD
  Link["Lien PWA ou Scan QR"] --> Gate{"18+ validé sur l'appareil ?"}
  Gate -->|Non| Modal18["Portail 18+ bloquant (INV-6)"]
  Modal18 -->|J'ai 18 ans — Entrer| Route{"Destination initiale ?"}
  Modal18 -->|Moins de 18 ans| Exit18["Écran neutre de sortie (retour possible)"]
  Gate -->|Oui| Route
  Route -->|Lien QR / Code salon| Lobby["Salon QR & Partie Le 99 (E04)"]
  Route -->|Ouverture normale| QG["QG — Taverne 2.5D (E01)"]
  QG -->|Dock: Jeux / Table / Canapé| Cat["Tiroir Catalogue Jeux"]
  QG -->|Dock: Bar / Comptoir| Bar["Tiroir Le Bar"]
  QG -->|HUD: Invité / Avatar| Profil["Tiroir Invité / Profil (E02)"]
  QG -->|Rejoindre avec un code| Lobby
  Cat -->|Tap carte| Fiche["Fiche Jeu (remplace le tiroir)"]
  Fiche -->|← Jeux| Cat
  Fiche -->|Lancer sur 1 tel| Local["Partie locale plein écran (E03)"]
  Fiche -->|Créer un salon QR / Rejoindre avec un code| Lobby
```

- **Habillage de navigation (barres fixes) :**
  - **Barre haute fixe (HUD) :** plaque gauche `18+ · La Taverne` (informative, non cliquable partout) ; bouton droit `INVITÉ` (ou avatar connecté). **En partie plein écran (`E03` / `E04`), le bouton Profil est masqué/verrouillé** pour éviter tout empilement de tiroir ou toute redirection OAuth qui détruirait une manche en cours ; lors d'une connexion OAuth lancée depuis le QG ou un tiroir, la route d'origine (`returnTo`) est restaurée après callback.
  - **Dock bas fixe (zone du pouce) :** 3 boutons mécaniques (`QG`, CTA ambre central `{totalCount} Jeux`, `Bar`), masqué en partie plein écran.
  - **Profondeur maximale des tiroirs :** la PWA affiche au maximum **1 niveau de tiroir** au-dessus de la Taverne. Ouvrir une *Fiche Jeu* depuis le *Catalogue* remplace le contenu du tiroir courant avec un bouton retour `← {totalCount} Jeux` et un bouton fermer `×` vers le QG.
  - **Repères de zones Taverne :** les 3 zones disposent de grandes zones tactiles directes verrouillées sur le repère de l'illustration WebP ([DESIGN.md — Mise en page et espacements](DESIGN.md#mise-en-page-et-espacements)) ; les 3 repères flottants (`Le Bar`, `Table`, `Canapé`) restent visibles par défaut pour tenir `OKR-1 ≤ 15 s` *(voir `H-1`)*.
  - **Adaptativité grand écran, paysage et clavier :** voir [DESIGN.md — Mise en page et espacements](DESIGN.md#mise-en-page-et-espacements) *(et `H-2`)*.

→ Référence de composition Taverne & 4 surfaces principales : [taverne-vivante-cel-shading.html](../design-direction-appli-jeux-soiree/mockups/taverne-vivante-cel-shading.html).

## Voix et ton microcopy

Posture produit : **complice, directe, nocturne et courte** — comme un pote qui anime la table à minuit. Phrases courtes (≤ 12 mots sur boutons et bandeaux), zéro jargon réseau ou erreur brute, zéro ton moralisateur hors mention responsable légale.

**Libellés canoniques des boutons transverses** *(à utiliser à l'identique dans l'UI et les tests)* : `« J'ai 18 ans — Entrer »`, `« Moins de 18 ans »`, `« Effacer la recherche »`, `« Réessayer maintenant »`, `« Retirer du salon »`, `« Retour à la Taverne »`, `« Lancer sur 1 tel »`, `« Créer un salon QR »`, `« Rejoindre avec un code »`, `« Continuer en Invité »`.

| Contexte | À écrire | À proscrire |
|---|---|---|
| Portail `18+` | « Réservé aux majeurs (18+). L'abus d'alcool est dangereux pour la santé, à consommer avec modération. » / « J'ai 18 ans — Entrer » | Pavé juridique de 3 paragraphes ou leçon de morale |
| Recherche vide | « Aucun jeu pour “`{query}`”. » + « Voir les `{totalCount}` jeux » / « Effacer la recherche » | « 0 résultat trouvé dans le catalogue » |
| Hors-ligne local | « Hors-ligne · Les `{totalCount}` règles et le Bar restent prêts. » | « Erreur réseau : vous êtes déconnecté » |
| Hors-ligne sur action multi | « 4G requise pour le salon QR. Les jeux locaux restent ouverts. » | « ERR_NETWORK_OFFLINE » |
| Reconnexion QR (joueur) | « Connexion perdue — Reconnexion en cours… Ta main reste au chaud. » | « WebSocket disconnected (code 1006) » |
| Reconnexion QR (table) | « `{pseudo}` se reconnecte… Sa main reste au chaud. » | « En attente de synchronisation client » |
| Main masquée | « Maintenir pour voir la main » / « Relâche pour cacher » | « Cliquer pour afficher vos cartes » |
| Compte optionnel | « Invité · Tout est ouvert » / « Connecte-toi pour garder ton perso et tes favoris » | « Créez un compte pour débloquer l'application » |

## Patrons de composants

Règles comportementales partagées (spécifications visuelles dans [DESIGN.md — Composants](DESIGN.md#composants)) :

| Composant | Surfaces | Règles comportementales |
|---|---|---|
| **Portail `18+` (`gate-18`)** | Entrée froide | Bloque l'accès avant validation. Ignore les taps extérieurs et la touche Retour. Enregistre la validation via un wrapper storage tolérant aux pannes (repli `sessionStorage` puis mémoire si `localStorage` est bloqué). |
| **Bouton d'action principal (`cta-primary`)** | Dock bas, Fiche Jeu, Portail `18+` | Déclenche l'action principale de la surface en 1 tap. Passe en état désactivé explicite avec message d'aide si le réseau manque sur une action en ligne. |
| **Tiroir / modale (`modal-drawer`)** | Catalogue, Fiche Jeu, Bar, Profil | Entre au-dessus de la Taverne assombrie. Se ferme par le bouton `×`, le tap sur le fond ou le bouton `QG`. Jamais deux tiroirs empilés. |
| **Carte de jeu (`card-game`)** | Tiroir Catalogue | Affiche nom, résumé court et badge de mode (`Multi QR`, `1 tel`, `Règles`). Un tap ouvre la *Fiche Jeu* correspondante dans le même tiroir. |
| **Fiche cocktail (`card-bar`)** | Tiroir `Le Bar` | Lecture seule en ardoise sombre avec doses et niveau d'intensité. Aucune action de commande ni de partage en V1. |
| **Sélecteur `Souka / India / Nico` (`badge-*`)** | Fiche Jeu | Affiche uniquement les variantes définies dans le catalogue (1, 2 ou 3 boutons ; badge `Règle unique` si 1 seule variante ; sélection par défaut sur `india` si présente, sinon la 1re variante disponible). Met à jour les règles sans rechargement. |
| **Recherche & filtres catalogue** | Tiroir Catalogue | Filtre instantanément à la frappe en normalisant accents, casse, ponctuation, tirets et espaces (`chiffou doigts` trouve *Chiffou-doigts* ; une saisie d'espaces seuls est traitée comme vide). Affiche un bouton `×` dès 1 caractère saisi. Pour un joueur connecté, les favoris correspondant au filtre/terme actif sont épinglés en tête de liste sans jamais être dupliqués. |
| **Tapis feutre & Main masquée (`felt-tray`)** | Fiche *Le 99*, Salon *Le 99* (`E04`) & gobelet *Kinito* (`E03`) | Affiche les cartes (ou dés secrets de *Kinito*) face cachée au repos. Révèle les faces uniquement pendant un appui continu (`pointerdown` → `pointerup`/`pointercancel`) ou maintien clavier (`Space`/`Enter`). |
| **Bandeau réseau / salon (`banner-status`)** | Haut du tiroir ou haut de partie | Reste non bloquant en mode local. En salon QR, signale la perte réseau, la reconnexion automatique, l'attente d'un joueur en reconnexion, puis le retour en ligne pendant `2 s`. |
| **Dock bas mécanique & Tiroir Profil** | Taverne (hors parties plein écran) | Dock fixe 3 boutons (`QG`, `{totalCount} Jeux`, `Bar`). Tiroir Profil ouvert uniquement à la demande ([`INV-2`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants)), avec « Continuer en Invité » toujours visible, déconnexion (purge du cache profil local) et lien « Mentions légales & Confidentialité ». |

## Patrons d'états

→ Planche interactive des 5 états limites critiques (`ST-1` à `ST-5`) : [etats-limites.html](mockups/etats-limites.html).

### Règles normatives des 5 états limites critiques

- **ST-1 — Portail majeur `18+` ([`INV-6`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants)) :**
  - `LORSQUE` un visiteur ouvre la PWA sans validation `18+` locale, la PWA doit afficher le portail `18+` plein écran avant toute autre surface.
  - `LORSQUE` le visiteur confirme « J'ai 18 ans — Entrer », la PWA doit enregistrer cette validation sur l'appareil via le wrapper storage (`localStorage` → `sessionStorage` → mémoire, *voir `H-3`*).
  - `LORSQUE` le visiteur valide le portail `18+`, la PWA doit ouvrir directement la destination initiale (Taverne ou salon QR scanné) sans nouveau scan.
  - `SI` le visiteur sélectionne « Moins de 18 ans », `ALORS` la PWA doit afficher un écran neutre sans lien vers les jeux ni vers Le Bar, **sans persister le refus en `localStorage`** et avec une action discrète de retour au portail (ou retour au rechargement) pour récupérer un faux tap.
- **ST-2 — Recherche vide dans le catalogue :**
  - `LORSQUE` la combinaison saisie normalisée et filtre renvoie zéro jeu, le tiroir Catalogue doit afficher l'état vide avec le terme saisi et le bouton « Effacer la recherche ».
  - `SI` le filtre actif cache des jeux correspondant au terme sur l'ensemble du catalogue, `ALORS` le tiroir Catalogue doit afficher en priorité le bouton « Chercher dans les `{totalCount}` jeux (`{n}`) ».
- **ST-3 — 4G instable & mode hors-ligne PWA ([`OKR-1`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#okrs)) :**
  - `TANT QUE` l'appareil est hors-ligne après un premier chargement, la PWA doit servir depuis le cache local la Taverne WebP, les polices locales `.woff2`, les `{totalCount}` règles, Le Bar et les 6 jeux locaux (`E03`).
  - `TANT QUE` l'appareil est hors-ligne en usage local, la PWA doit afficher une pastille discrète `{colors.diff-india}` sans interrompre la lecture ni la partie ; pour un joueur connecté, les favoris modifiés et les parties `E03` terminées sont mis en file locale (`IndexedDB`/`localStorage`) avec mention discrète puis synchronisés automatiquement au retour réseau.
  - `SI` un joueur déclenche une action en ligne (salon QR, ouverture directe `/room/:code` ou connexion compte) alors que `!navigator.onLine`, `ALORS` la PWA doit afficher l'écran ou le bandeau hors-ligne dédié avec « Réessayer maintenant » et « Retour à la Taverne » (jamais « Ce salon n'est plus actif » par erreur).
  - `LORSQUE` la connexion réseau revient, la PWA doit réactiver automatiquement les actions en ligne, rejouer la file de synchronisation locale et masquer le bandeau hors-ligne.
- **ST-4 — Reconnexion salon QR ([`INV-5`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants), [`OKR-3`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#okrs)) :**
  - `SI` la connexion temps réel coupe pendant une partie QR, `ALORS` le client doit masquer immédiatement les cartes privées et afficher « Connexion perdue — Reconnexion en cours… ».
  - `SI` la connexion temps réel coupe, `ALORS` le client doit tenter une reconnexion automatique avec le jeton indexé par salon (`room_token:{roomCode}`, cible `< 5 s`) sans nouveau scan QR.
  - `SI` la reconnexion dépasse `5 s`, `ALORS` le client doit afficher le bouton manuel « Réessayer maintenant ».
  - `TANT QUE` un joueur est en reconnexion, le serveur de salon doit conserver sa main et son tour ([`INV-5`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants)) et afficher « `{pseudo}` se reconnecte… » à la table.
  - `SI` le joueur actif reste déconnecté plus de `25 s` **à compter de l'arrivée de son tour**, `ALORS` l'interface de l'hôte doit proposer « Passer son tour » et « Retirer du salon » *(voir `H-4`)* ; un joueur déconnecté hors de son tour n'est pas retiré prématurément avant son tour.
  - `SI` l'hôte coupe ou quitte le salon (en salle d'attente ou en partie), `ALORS` le serveur doit transférer automatiquement le rôle d'hôte au plus ancien joueur connecté (immédiatement sur départ volontaire, ou après `25 s` d'absence) avec notification à la table.
  - `SI` un joueur déconnecté atteint l'expiration de grâce (`120 s`) sans action de l'hôte, `ALORS` le serveur le retire automatiquement, remet ses cartes sous la pioche et renvoie `SESSION_EXPIRED` s'il tente ensuite de se reconnecter.
  - `SI` un lien ou QR pointe vers un salon expiré, terminé ou perdu après redémarrage serveur (`ROOM_NOT_FOUND` / `ROOM_EXPIRED`), `ALORS` le client doit stopper les tentatives de reconnexion et afficher « Ce salon n'est plus actif. » avec « Créer un salon QR » et « Retour à la Taverne ».
  - `SI` un nouveau joueur scanne le QR d'un salon déjà passé à `en_cours` (`ROOM_ALREADY_STARTED`), `ALORS` la PWA doit afficher un écran dédié « Partie déjà lancée » avec « Retour à la Taverne ».
- **ST-5 — Main masquée anti-regard ([`INV-4`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants)) :**
  - `TANT QUE` le joueur n'effectue pas le geste d'appui maintenu (bouton « Maintenir pour voir la main », appui continu sur une carte, ou touche `Space`/`Enter` maintenue au clavier), le client doit afficher toutes les cartes privées (et le gobelet secret *Kinito*) face cachée *(voir `H-5`)*.
  - `LORSQUE` un événement `pointerup`, `pointercancel`, `keyup`, `blur` ou `visibilitychange` survient (écoutés sur `window` avec `setPointerCapture`), le client doit re-masquer les cartes privées en moins de `100 ms`.

### Autres états transverses

*(Les 5 états critiques `ST-1` à `ST-5` sont spécifiés de façon normative juste au-dessus.)*

| État | Surface | Traitement UI | Action de sortie |
|---|---|---|---|
| **Chargement froid (> `400 ms`)** | Taverne / Tiroirs | Fond `{colors.surface-night}` immédiat + silhouettes statiques, décor WebP local | Affichage progressif dès cache prêt |
| **Focus & saisie clavier** | Recherche / Contrôles | Contour `:focus-visible` `3px {colors.primary-amber}` ; barre de recherche et filtres restent visibles au-dessus du clavier (`visualViewport`) | Tap extérieur ou bouton `×` |
| **Jeu à 1 ou 2 variantes** | Fiche Jeu | Affiche uniquement les niveaux existants (badge `Règle unique` si 1 seul ; défaut sur `india` sinon 1re variante) | Changement de niveau ou lancement |
| **Bar sans recettes (`OQ-1`)** | Tiroir `Le Bar` | Carte ardoise « L'ardoise du Bar arrive bientôt. » (zéro recette fictive en prod) | Retour `QG` ou `{totalCount} Jeux` |
| **Échec compte / OAuth** | Tiroir Profil (`E02`) | Bandeau court « Connexion impossible pour le moment. » | « Réessayer maintenant » ou « Continuer en Invité » (1 tap) |
| **Profil incomplet (`E02`)** | Tiroir Profil (`E02`) | Invite non bloquante à choisir pseudo et avatar caricaturé (valeurs par défaut pré-remplies) | « Valider » ou fermeture libre |
| **Caméra refusée / saisie code (QR)** | Rejoindre salon (`E04`) | Explication courte + champ de saisie du code salon (`4` à `6` caractères majuscules) accessible via « Rejoindre avec un code » | Saisie du code vers `/room/:code` ou caméra native OS |
| **Salon plein ou échéance `2 h` (`E04`)** | Salon *Le 99* | `ROOM_FULL` (> `10` joueurs) : message explicite + « Retour à la Taverne » ; alerte table 5 min avant la limite absolue de `2 h` | Retour Taverne ou fin de manche propre |
| **Mise à jour PWA disponible** | Hors partie active | Bandeau discret « Nouvelle version prête » (jamais de rechargement forcé en partie `E03` ou `E04`) | « Actualiser » (hors partie) |

## Primitives d'interaction

*(Pour les timings et métriques visuelles — `translateY(3px)`, `80ms`, `220ms`, cibles `48px`/`44px` et `prefers-reduced-motion` — voir [DESIGN.md — Élévation et profondeur](DESIGN.md#élévation-et-profondeur) et [Mise en page et espacements](DESIGN.md#mise-en-page-et-espacements).)*

- **Retour haptique léger :** micro-vibration optionnelle (`10–15 ms` si supportée par l'appareil, ignorée silencieusement sinon) au tap mécanique.
- **Appui maintenu (*Hold-to-reveal*) :** `touch-action: none`, `user-select: none` et blocage de `contextmenu` obligatoires sur le bouton d'aperçu, les cartes privées et le gobelet *Kinito* ; relâchement garanti via `setPointerCapture` et écouteurs `pointerup`/`pointercancel` sur `window`, avec équivalent clavier `keydown`/`keyup` (`Space`/`Enter`).
- **Pose de carte volontaire à une main (*Le 99*, `H-6`) :** geste continu compatible avec `ST-5` à une main — le joueur maintient appuyé pour révéler sa main, glisse le pouce sur la carte voulue et la pousse vers la table (ou tape sur une carte pendant l'aperçu) ; une pastille de confirmation affiche **uniquement la carte sélectionnée** (et le choix `+10` / `-10` si c'est un `Valet`), tandis que les 3 autres cartes restent face cachée ; un tap sur « Poser » valide le coup et tout relâchement ou annulation re-masque immédiatement.
- **Protection contre les gestes système & suspension (`E03`) :** `touch-action: manipulation` et `overscroll-behavior: contain` globaux ; l'état d'une partie locale `E03` est persisté en `sessionStorage` à chaque action pour survivre au verrouillage ou à la suspension d'onglet, le geste Retour OS (`popstate`) ouvre la confirmation de sortie, et `WakeLock` est activé pendant la manche si supporté.
- **Confirmation de sortie de partie :** `LORSQUE` un joueur tente de quitter une partie en cours (`E03` ou `E04`), la PWA doit demander une confirmation en 1 tap (« Quitter la partie en cours ? »).
- **Anti-patterns comportementaux bannis :** mur de connexion bloquant ou relance pop-up ([`INV-2`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#invariants)) ; double empilement de tiroirs ou modales ; main privée visible au repos ou persistante après changement d'onglet.

## Socle d'accessibilité

Posture pragmatique « soirée nocturne » *(voir `H-7` ; pour les contrastes WCAG AA, tailles de police, cibles tactiles et `prefers-reduced-motion`, voir [DESIGN.md](DESIGN.md))* :

- **Sémantique modale & annonces dynamiques :** `role="dialog"` + `aria-modal="true"` sur `gate-18` et tiroirs ; `aria-live="polite"` sur `banner-status` (réseau, reconnexion, transfert d'hôte) ; `aria-label` explicite en français sur chaque bouton icône et zone tactile.
- **Navigation clavier :** `:focus-visible` `3px {colors.primary-amber}` sur tous les contrôles interactifs ; accès complet au geste *hold-to-reveal* via `Space`/`Enter` maintenus.

## Parcours clés

### Parcours 1 — Lancer un jeu ou lire des règles vite fait ([`UJ-1`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#parcours))

*Protagoniste : Lucas (hôte de soirée), 23 h 40, salon d'appartement en 4G capricieuse.*

1. Lucas ouvre le lien de la PWA sur son téléphone Android.
2. *(1re visite uniquement)* Le portail `18+` (`ST-1`) s'affiche ; il tape « J'ai 18 ans — Entrer ».
3. La Taverne 2.5D s'affiche depuis le cache local ; Lucas tape sur `{totalCount} Jeux` (1 tap, `INV-3`).
4. Il saisit « precho » ; la carte *Précho* (`1 tel`) apparaît malgré l'absence d'accent.
5. Il tape sur *Précho* : le tiroir bascule sur la *Fiche Jeu*, il choisit `Nico` et lit les règles ou tape « Lancer sur 1 tel ».
6. **Résultat :** La table lance la partie en moins de `15 s` (`OKR-1`), sans compte et sans Discord.

- **Chemin d'échec A (`ST-2`) :** faute de frappe « prechot » → état recherche vide + bouton 1 tap « Effacer la recherche ».
- **Chemin d'échec B (`ST-3`) :** coupure 4G → pastille « Hors-ligne · Mode local prêt » → la fiche et la partie locale continuent sans coupure.

### Parcours 2 — Lancer Le 99 en multijoueur QR avec coupure 4G ([`UJ-2`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#parcours))

*Protagonistes : Chloé (hôte) et Sam (joueur invité), 00 h 30, table de 5 amis.*

1. Chloé ouvre `{totalCount} Jeux` → *Le 99* → sélectionne `Nico` → tape « Créer un salon QR ».
2. La salle d'attente du salon affiche un QR code contrasté et un code court de secours (`4` à `6` caractères).
3. Sam scanne le QR code avec l'appareil photo de son téléphone (ou tape « Rejoindre avec un code » depuis le QG si la caméra est refusée).
4. *(1re visite de Sam)* Le portail `18+` (`ST-1`) apparaît ; il valide, entre son pseudo *Sam* en *Invité* (`INV-2`, validé sur 2–16 caractères et suffixé automatiquement en cas d'homonyme) et rejoint le salon sans nouveau scan.
5. Chloé démarre la partie : chaque téléphone reçoit ses 4 cartes privées **face cachée** (`INV-4`, `ST-5`).
6. À son tour, Sam maintient sa main à une main, glisse le pouce sur son `Valet`, choisit `-10` sur la confirmation (les 3 autres cartes restant cachées) et valide « Poser » (`H-6`).
7. En pleine manche, la 4G de Sam coupe : ses cartes se re-masquent (`ST-5`), son écran affiche « Connexion perdue — Reconnexion en cours… Ta main reste au chaud. » (`ST-4`), et le serveur garde sa main et son tour (`INV-5`) pendant que la table voit « Sam se reconnecte… ».
8. **Résultat :** En `3 s` (`OKR-3`), Sam retrouve automatiquement sa main cachée et son tour sans nouveau scan, pose son `Roi (70)` et termine la manche jusqu'à 99.

- **Chemin d'échec A (`ST-4`) :** si Sam reste déconnecté plus de `25 s` à son tour, Chloé dispose de « Passer son tour » / « Retirer du salon » (et si Chloé coupe à son tour, le rôle d'hôte est transféré automatiquement au joueur connecté suivant après `25 s`).
- **Chemin d'échec B (`ST-4`) :** un scan d'ancien QR affiche « Ce salon n'est plus actif. » + 1 tap « Retour à la Taverne » ; un scan sur partie déjà en cours affiche « Partie déjà lancée ».

### Parcours 3 — Consulter Le Bar hors-ligne ([`UJ-3`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#parcours))

*Protagoniste : Mehdi (barman), 01 h 15, cuisine en sous-sol sans réseau.*

1. Mehdi ouvre la PWA en cache et tape `Bar` dans le dock bas (ou sur le Comptoir à tireuse).
2. La pastille discrète affiche « Hors-ligne · Mode local prêt » (`ST-3`) et l'ardoise *Le Bar* s'ouvre instantanément.
3. **Résultat :** Mehdi lit les doses sans éblouir la pièce et prépare la tournée en `10 s`.

- **Chemin d'échec :** si les recettes ne sont pas encore importées (`OQ-1`), l'ardoise affiche « L'ardoise du Bar arrive bientôt. » sans recettes factices.

### Parcours 4 — Revenir avec son profil de bande sans bloquer les invités ([`UJ-4`](../prd-appli-jeux-soiree/prd-appli-jeux-soiree.md#parcours))

*Protagoniste : Léa (joueuse habituée), 2e soirée.*

1. Léa arrive sur la Taverne directement en *Invité* (zéro mur de connexion).
2. Elle tape `INVITÉ` en haut à droite → « Se connecter avec Google » (`E02`).
3. **Résultat :** Elle retrouve son avatar caricaturé dans le HUD, ses favoris épinglés en tête de liste et son historique (`OKR-4`).

- **Chemin d'échec :** si Google OAuth échoue ou si la 4G coupe, le tiroir affiche « Connexion impossible pour le moment. » + bouton 1 tap « Continuer en Invité ».

## Hypothèses retenues

*(Choix par défaut approuvés en bloc lors du passage rapide — révisables avant ou pendant les épiques concernés.)*

| ID | Section / État | Hypothèse retenue |
|---|---|---|
| **H-1** | [Architecture de l'information](#architecture-de-linformation) | Repères de zone Taverne (`Le Bar`, `Table`, `Canapé`) visibles par défaut plutôt que masqués. |
| **H-2** | [DESIGN.md — Mise en page et espacements](DESIGN.md#mise-en-page-et-espacements) | Centrage dans une colonne mobile `480px` max sur grand écran (`≥ 431px`). |
| **H-3** | [Patrons d'états](#patrons-détats) (`ST-1`) | Validation `18+` mémorisée durablement sur l'appareil (1 seule fois, jamais le refus) pour préserver `OKR-1 ≤ 15 s`. |
| **H-4** | [Patrons d'états](#patrons-détats) (`ST-4`) | Délai de `25 s` à compter du tour du joueur absent avant affichage des boutons de secours hôte (« Passer son tour » / « Retirer du salon ») et transfert automatique du rôle d'hôte après `25 s` d'absence. |
| **H-5** | [Patrons d'états](#patrons-détats) (`ST-5`) | Aucun mode « garder la main ouverte » en V1 afin d'éliminer le risque d'oubli sur la table (`INV-4`). |
| **H-6** | [Primitives d'interaction](#primitives-dinteraction) | Pose d'une carte dans *Le 99* par geste continu à une main (maintien + sélection/glisser + confirmation affichant la seule carte choisie et son éventuel choix `+10`/`-10`). |
| **H-7** | [Socle d'accessibilité](#socle-daccessibilité) | Socle pragmatique WCAG AA nocturne + ARIA minimal propre + support clavier de l'appui maintenu (sans audit lecteur d'écran formel en V1). |
