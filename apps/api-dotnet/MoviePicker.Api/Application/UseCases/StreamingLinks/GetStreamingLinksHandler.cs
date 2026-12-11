using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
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

    private readonly IStreamingLinkSource _source;
    private readonly SharedCacheReadThrough _cache;

    public GetStreamingLinksHandler(IStreamingLinkSource source, SharedCacheReadThrough cache)
    {
        _source = source;
        _cache = cache;
    }

    public Task<StreamingLinksResponse> HandleAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default) =>
        _cache.GetOrLoadCheckedAsync(
            CacheKey(tmdbId, mediaType),
            KeptFor,
            async token =>
            {
                var offers = await _source.FindAsync(tmdbId, mediaType, token).ConfigureAwait(false);
                return new CacheLoad<StreamingLinksResponse>(
                    ToResponse(StreamingLinkResolver.Resolve(offers ?? [])),
                    IsComplete: offers is not null);
            },
            ct: ct);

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
