---
paths:
  - "apps/web/src/**/*.{css,ts,tsx}"
  - "apps/web/tooling/{browserTargets,colorMixFallback,backdropFilterPrefix}*"
  - "e2e/{iphone-layout,color-mix-fallback}.spec.ts"
---

# iPhone, iPad et vieux Safari

**Plancher : iOS 15.4**, écrit une seule fois dans `browserslist` de `apps/web/package.json`. Le baisser ferait perdre `<dialog>`, `dvh`, `:has()` et `@layer`.

Trois contrôles s'y réfèrent, chacun avec un angle mort : `eslint-plugin-compat` voit les API globales mais pas les méthodes, `check:architecture` voit le CSS et la liste `NEWER_JS_APIS`, `tsc` (`lib` ES2022) voit les méthodes ECMAScript. Une API récente qu'aucun ne connaît s'ajoute à `NEWER_JS_APIS` ; une API globale détectée avant usage, à `FEATURE_DETECTED_BROWSER_APIS` (`eslint.config.mjs`).

## Vérifier dans WebKit

Tout changement d'écran se vérifie dans WebKit en plus de Chromium, avec une capture de chaque écran mobile touché. La méthode est dans `/verify`. Un écran mobile nouveau gagne son cas dans `e2e/iphone-layout.spec.ts`.

Ce WebKit est récent : il ne montre ni les chemins de Safari 15.4 à 17.3, ni le défilement derrière une feuille, le clavier, le partage natif ou le retour dans l'app installée. Ces points s'annoncent « à confirmer sur un téléphone », pas comme vérifiés.

## Pièges

**CSS**
- `color-mix()` (Safari 16.2) : seulement dans les jetons de la fondation et de `landingPalette.css`, que `colorMixFallback.ts` recalcule. Ailleurs, déclarer la même propriété sans lui juste avant, et sans `var()` dans le mélange, sinon Safari perd aussi le repli.
- `::backdrop` n'hérite d'aucune propriété personnalisée avant 17.4 : un jeton qu'il lit se déclare dans le bloc `:root, ::backdrop`.
- `backdrop-filter`, `user-select`, `user-drag` s'écrivent en double, la version `-webkit-` d'abord : dans l'autre ordre, Lightning CSS supprime la version standard et le flou disparaît de Chromium.
- Corps défilant d'une fenêtre en colonne : `flex: 1 1 auto; min-height: 0`, pas `flex: 1`, que Safari résout à zéro sous un `max-height`.
- Hauteur minimale d'une page en `svh`, sinon le pied de page glisse avec la barre de Safari ; `dvh` pour une feuille ou une barre fixe.
- Marges de sécurité : `max(<marge>, env(safe-area-inset-*))` à gauche et à droite en paysage, celle du bas sur le pied des feuilles. `--mobile-nav-height` l'inclut déjà.
- Les réglages iOS globaux (`text-size-adjust`, `tap-highlight-color`, champ de date, autofill) vivent dans `01-foundation.css` et `02-forms-and-content.css`.

**Saisie et gestes**
- Un champ sous 16 px fait zoomer la page au focus : remettre `var(--font-size-md)` sous `@media (pointer: coarse)`.
- Recherche : `type="search"`, `enterKeyHint="search"`, `autoCorrect="off"`.
- Surface glissable : `touch-action: none`. Image sous un glisser : `pointer-events: none` et `-webkit-user-drag: none`.

**JavaScript**
- Pas d'assertion arrière dans une expression régulière (`(?<=`, `(?<!`), erreur de syntaxe avant 16.4 : dans `sw.ts`, le service worker ne s'installerait plus.
- `navigator.share` et `clipboard.writeText` s'appellent dans le geste, sans `await` avant.
- `requestIdleCallback`, `share`, `clipboard` et `Notification` ont chacun un repli.
- Un élément `popover` (Safari 17) ne passe pas au-dessus d'une `<dialog>` avant : prévoir le rendu dans la fenêtre.
- L'app installée n'a pas `Safari` dans son user agent : interroger d'abord `isStandaloneRuntime()` et `isIosRuntime()` (`shared/hooks/usePwaInstall.ts`).
- Le push n'existe que dans l'app installée (16.4) : proposer l'installation (`usePwaInstallClick`), pas « non disponible ».
- Télécharger un blob par `shared/utils/downloadBlob.ts`, qui diffère la révocation de l'URL.
