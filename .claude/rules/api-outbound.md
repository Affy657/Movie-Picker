---
paths:
  - "apps/api-dotnet/MoviePicker.Api.Infrastructure/Web/Outbound*.cs"
  - "apps/api-dotnet/MoviePicker.Api.Infrastructure/{Tmdb,Email,Push,Letterboxd,DoesTheDogDie,MovieOfTheNight,Google,GitHub,Posters}/**/*.cs"
---

# Appels sortants

Tout client HTTP vers un service tiers passe par `AddOutboundResilience` (`Infrastructure/Web/OutboundResilience.cs`) et s'ajoute à `OutboundClientsResilienceTests`. Une panne ressort en `HttpRequestException`, que les replis des adaptateurs connaissent.

- **Ne se rejoue que ce qui est rejouable** : lecture, ou requête avec un `Idempotency-Key` que le service déduplique (Resend). Un `POST` sans clé ne repart pas : une notification push arriverait deux fois. Un 409 ne se rejoue pas.
- Un 429 n'ouvre jamais le disjoncteur et ne se rejoue que si la politique le dit (`RetriesTooManyRequests`).
- Service facturé à l'appel ou à quota (Movie of the Night, DoesTheDogDie) : `MaxRetryAttempts: 0`.
- Service joint sous plusieurs hôtes : `AddOutboundResiliencePerService`. Web Push se range par domaine connu, pas par hôte, que l'abonné choisit.
- Client qui plafonne la taille du corps : `AttemptReadsTheWholeBody: false`.
- `client.Timeout` vient de la politique (`OutboundPolicy.ClientTimeout`), sinon `HttpClient` tranche avant Polly par une exception que personne ne rattrape.
- TMDB : le pipeline est devant `TmdbThrottleHandler`, donc chaque essai reprend un jeton du budget de débit. Pas de délai total, qui compterait l'attente dans la file des passes de fond.
- Un délégué qui réécrit la requête le fait de façon idempotente, chaque essai repasse par lui.

La sonde de la page de statut (`HttpServiceEndpointProbe`) reste hors du pipeline : elle mesure une panne, elle ne doit pas la masquer.
