---
paths:
  - "apps/web/src/**/*.{css,tsx}"
  - "design/mockups/**"
---

# Interface web

## Réutiliser avant d'écrire

Chercher une primitive de `apps/web/src/shared/components/`, sinon lui ajouter une variante, et en dernier recours écrire un composant local. Props, états, accessibilité et valeurs des jetons sont dans `docs/design-system.md`, à mettre à jour dans le même commit.

| Besoin | Composant |
|---|---|
| Bouton, lien en forme de bouton | `Button`, `buttonClass` sur un `<Link>`, `LinkButton` ; un état actif se dit par `variant`, pas par une classe |
| Icône seule | `IconButton`, `iconButtonClass` |
| Retour | `BackLink` ; le libellé est le nom de la page parente, jamais « Retour » |
| Fenêtre | `Modal` avec `ModalBody`, `ModalFooter`, `ModalActions` ; `title` pour la barre de titre ; seul endroit où `<dialog>` est écrit |
| Dialogue câblé | `ConfirmDialog`, `ShareDialog`, `ConsentDialog`, `DialogTitleBar` |
| Feuille mobile | `Sheet` ; feuille sur téléphone et fenêtre sur grand écran : `ResponsiveDialog`, pas de bascule `useIsMobile` recopiée |
| Bandeau flottant | `Notice` |
| Étiquette, filtre, lien externe | `Chip` |
| Compteur, point d'état | `CountBadge`, `StatusDot` |
| Surface | `Card` ; encart en creux : `surface="sunken"` |
| Page de formulaire seul | `FormPageShell` |
| Champ | `Field`, qui câble `label`, `hint`, `error` et `aria-describedby`, avec `NumberInput`, `PasswordInput`, `SearchField`, `Toggle`, `DateTimePicker` (jamais un `datetime-local` natif) ; un groupe prend `<span className="label" id>` et `ariaLabelledBy` |
| Choix exclusif | `SegmentedRadioGroup` (2 à 5 options courtes), `ChoiceGroup` et `ChoiceCard` (cartes, emoji, couleurs) |
| Réglage | `ToggleRow` ; feuille partagée `SettingsSection.module.css` |
| Année, durée et note d'un titre | `MovieFacts`, `useMovieFacts` : toujours les trois, dans cet ordre, la note avec son maximum, maquettes comprises (`facts()` de `design/mockups/base_screens.py`) |
| Personnes | `Avatar`, `AvatarStack`, `PersonRow` |
| État de page | `EmptyState`, `ErrorState` (page entière), `InlineError` (un bloc), `SignedOutState`, `Skeleton`, `ErrorBoundary` |
| Créer un compte ou se connecter | `AccountChoiceLinks`, `AccountPromptLink`, avec `returnTo` |
| Titres | `typography.module.css` : `pageTitle` sur le `<h1>`, `overline` en surtitre, `sectionLabel` pour un groupe |
| Menu | `Menu`, `Dropdown` ; déclencheur sur mesure : `useMenuState()`, `MenuPanel`, `MenuItem` ; dans un portail ou en `fixed`, `MenuPanel anchored={false}` |
| Onglets, info-bulle | `Tabs` et `TabPanel`, même pour deux onglets dans une fenêtre ; `Tooltip`, `InfoBubble` |
| Divers | `PageLayout`, `Spinner`, `QrCode`, `EventLifecyclePill`, `ViewModeToggle` |

Conventions de props : `ariaLabel`, `ariaLabelledBy`, `ariaDescribedBy`, et le suffixe pour un sous-élément (`closeAriaLabel`). `label` est toujours un texte visible. `onChange` remonte la valeur.

## Une interface à plat

Jamais de cadre dans un cadre : une liste, un menu ou un formulaire dans une feuille, une fenêtre ou une carte se pose directement sur sa surface, sans bordure, fond ni rayon de plus (`MenuPanel embedded` dans une `Sheet`). Un groupe se dit par un intitulé ou un séparateur. Regarder la capture mobile d'une feuille avant de la montrer.

## Jetons

Toute valeur vient de `apps/web/src/styles/01-foundation.css`. `pnpm run check:architecture` refuse les littéraux et nomme le jeton attendu. Ce que son message ne dit pas :

- 1 px et 2 px sont des traits ; au-delà de 96 px, une valeur est une dimension de contenu, pas un jeton.
- Les primitives de couleur (`--blue-600`) restent dans la fondation et `landingPalette.css`. Un module consomme des rôles (`--color-primary`, `--color-surface-hover`).
- `--color-primary` colore des surfaces. Un texte ou un lien prend `--color-primary-text`, seul à garantir 4,5:1 pour chaque accent.
- Pas de `color-mix()` maison sur un rôle : la déclinaison `-bg`, `-border`, `-hover`, `-active`, `-sunken` ou `-translucent` existe, en clair, en sombre et sous `.on-dark`.
- Une surface flottante pose `--color-surface-raised` : en sombre, l'élévation se lit par un ton plus clair, pas par une ombre.
- Un canvas lit un jeton par `readCssToken`, une icône prend `ICON_SIZE.<pas>`.
- `foundationContrast.test.ts` valide tout changement de jeton de couleur.
- Points de rupture admis : `24.9375`, `29.9375`, `39.9375`, `47.9375`, `63.9375rem` en `max-width` ; `30`, `40`, `48`, `64`, `80rem` en `min-width`.

## Comportement

- `:hover` vit sous `@media (hover: hover)`, sinon l'état reste collé après un tap.
- Une `animation`, ou une `transition` de `transform`, a son pendant sous `prefers-reduced-motion: reduce`.
- Une cible tactile fait au moins 44 px. Un dessin plus petit garde sa taille et prend `composes: expanded from '@/shared/components/tapTarget.module.css'`.

## Centrage vertical du texte

Les fichiers Overpass servis (`apps/web/src/assets/fonts/`) ont des métriques réécrites par `pnpm --filter web generate:fonts` pour que le milieu de la ligne tombe au milieu des capitales. Un texte se centre donc comme n'importe quel bloc : aucun `translateY`, padding asymétrique ou `<span>` de correction. Un écart se corrige dans la police ou la mise en page.

- `centeredFontMetrics.test.ts` échoue après une montée de `@fontsource` ou une graisse ajoutée : relancer `generate:fonts` et committer les fichiers.
- Un texte tronqué (`overflow: hidden`) garde au moins `--leading-tight` : avec `line-height: 1`, accents et jambages sont coupés.
- Vérifier en mesurant l'écart entre le centre des glyphes (`measureText`) et celui de l'élément : moins d'un demi-pixel.

## Barre collante

Une barre `sticky` dont la hauteur change déclenche le scroll anchoring de Chrome et oscille au défilement lent. Garder sa hauteur constante en sortant le contenu variable, et poser `overflow-anchor: none` sur le conteneur de page.
