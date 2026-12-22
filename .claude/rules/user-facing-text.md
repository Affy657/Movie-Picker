---
paths:
  - "apps/web/src/shared/i18n/**"
  - "apps/api-dotnet/**/ServerCopy*.cs"
  - "apps/api-dotnet/**/{Errors,ErrorCodes}.cs"
  - "apps/api-dotnet/**/Email/**"
  - "CHANGELOG.md"
---

# Textes affichés et erreurs

- Textes courts et factuels. Pas de paragraphe d'introduction sous un titre, pas de phrase qui paraphrase l'écran, pas d'explication dans un état vide que son titre et son bouton disent déjà.
- On vouvoie, dans l'interface comme dans les textes du serveur (`Application/ServerCopy.cs`). Les tests `ServerCopyTests` et `localeParity.test.ts` refusent le tutoiement d'après `familiar-french.json` ; une description à la troisième personne prise pour un impératif s'exempte par sa clé dans `localeParity.test.ts`.
- `fr.ts` porte une espace insécable U+00A0 devant `? ! : ;` et à l'intérieur de « ». La coquille de `index.html` recopie le titre de l'accueil avec la même.
- Les textes de `/tech` sont dans `techFr.ts` et `techEn.ts`, chargés avec la page seulement.

## Une erreur métier

Elle se lève par `Errors.<Cas>()` (`Domain/Exceptions/Errors.cs`), qui porte un code stable de `ErrorCodes`, un message anglais de secours et ses paramètres. Le message de l'API n'arrive jamais tel quel à l'écran.

Ajouter un cas : la factory, le code, puis `apiErrors.<code>` dans `fr.ts` et `en.ts`. Un test d'API vérifie `ex.Reason`, pas `ex.Message`.
