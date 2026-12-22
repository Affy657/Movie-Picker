using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Shared;

public static class TitleAvailability
{
    public static async Task<WatchlistAvailabilityResponse> ResolveAsync(
        ITmdbMovieSearch tmdb,
        MoviePickerOptions options,
        IReadOnlyList<(int TmdbId, MovieMediaType MediaType)> titles,
        bool hasMore,
        CancellationToken ct)
    {
        if (titles.Count == 0)
            return new WatchlistAvailabilityResponse { HasMore = hasMore };

        var region = WatchRegion.Of(options.TmdbWatchProvidersRegion);
        var enrichments = await tmdb.GetEnrichmentsAsync([.. titles.Distinct()], region, CatalogLanguage.French, ct);
        var resolved = titles.Where(enrichments.ContainsKey).ToList();

        return new WatchlistAvailabilityResponse
        {
            Items = [.. resolved.Select(title => ToResponse(title, enrichments[title]))],
            Partial = resolved.Count < titles.Count,
            HasMore = hasMore
        };
    }

    private static WatchlistAvailabilityItemResponse ToResponse(
        (int TmdbId, MovieMediaType MediaType) title,
        TmdbMovieEnrichment? enrichment)
    {
        return new WatchlistAvailabilityItemResponse
        {
            TmdbId = title.TmdbId,
            MediaType = title.MediaType,
            WatchProviders = enrichment is null
                ? Array.Empty<WatchProviderOfferResponse>()
                : WatchProviderMapping.ToDto(enrichment.WatchProviders),
            TmdbWatchPageUrl = enrichment?.TmdbWatchPageUrl,
            VoteAverage = enrichment?.VoteAverage,
            RuntimeMinutes = enrichment?.RuntimeMinutes
        };
    }
}
