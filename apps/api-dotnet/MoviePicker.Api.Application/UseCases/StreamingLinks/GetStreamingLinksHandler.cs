using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Streaming;

namespace MoviePicker.Api.Application.UseCases.StreamingLinks;

public interface IGetStreamingLinksHandler
{
    Task<StreamingLinksResponse> HandleAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default);
}

public sealed class GetStreamingLinksHandler : IGetStreamingLinksHandler
{
    public static readonly TimeSpan KeptFor = TimeSpan.FromDays(1);

    private const string TmdbLogoBase = "https://image.tmdb.org/t/p/w45";
    private const string CanalPlusLogoFile = "gliWKhLJVdm7QwL1braBCRko5dx.png";

    private static readonly StreamingLinksResponse Nothing = new();

    private readonly IStreamingLinkSource _source;
    private readonly ITmdbMovieSearch _tmdb;
    private readonly string _region;
    private readonly SharedCacheReadThrough _cache;

    public GetStreamingLinksHandler(
        IStreamingLinkSource source,
        ITmdbMovieSearch tmdb,
        IOptions<MoviePickerOptions> options,
        SharedCacheReadThrough cache)
    {
        _source = source;
        _tmdb = tmdb;
        _region = WatchRegion.Of(options.Value.TmdbWatchProvidersRegion);
        _cache = cache;
    }

    public Task<StreamingLinksResponse> HandleAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default) =>
        _cache.GetOrLoadCheckedAsync(
            CacheKey(tmdbId, mediaType),
            KeptFor,
            token => LoadAsync(tmdbId, mediaType, token),
            ct: ct);

    private async Task<CacheLoad<StreamingLinksResponse>> LoadAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct)
    {
        var enrichment = await _tmdb.GetEnrichmentAsync(tmdbId, mediaType, _region, CatalogLanguage.French, ct).ConfigureAwait(false);
        if (enrichment is null)
            return new CacheLoad<StreamingLinksResponse>(Nothing, IsComplete: false);
        if (enrichment.WatchProviders.Count == 0)
            return new CacheLoad<StreamingLinksResponse>(Nothing, IsComplete: true);

        var offers = await _source.FindAsync(tmdbId, mediaType, ct).ConfigureAwait(false);
        return new CacheLoad<StreamingLinksResponse>(
            ToResponse(StreamingLinkResolver.Resolve(offers ?? [])),
            IsComplete: offers is not null);
    }

    private static StreamingLinksResponse ToResponse(Domain.Streaming.StreamingLinks resolved) => new()
    {
        Links = resolved.Links
            .Select(link => new StreamingLinkResponse
            {
                ProviderId = link.ProviderId,
                Access = link.Access,
                Url = link.Url,
                Price = link.Price,
                Currency = link.Currency,
            })
            .ToList(),
        Bundles = resolved.Bundles
            .Select(bundle => new StreamingBundleResponse
            {
                HostProviderId = bundle.HostProviderId,
                HostName = bundle.HostName,
                HostLogoPath = bundle.HostProviderId == StreamingLinkResolver.CanalPlusProviderId ? $"{TmdbLogoBase}/{CanalPlusLogoFile}" : string.Empty,
                IncludedProviderId = bundle.IncludedProviderId,
                IncludedName = bundle.IncludedName,
                Url = bundle.Url,
            })
            .ToList(),
    };

    private static string CacheKey(int tmdbId, MovieMediaType mediaType) =>
        $"streaming-links-v1:{(mediaType == MovieMediaType.Tv ? "tv" : "movie")}:{tmdbId}";
}
