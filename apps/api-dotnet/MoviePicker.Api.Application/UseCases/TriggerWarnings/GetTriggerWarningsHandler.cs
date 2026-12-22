using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.TriggerWarnings;

public interface IGetTriggerWarningsHandler
{
    Task<TriggerWarningsResponse> HandleAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default);
}

public sealed class GetTriggerWarningsHandler : IGetTriggerWarningsHandler
{
    private readonly ITriggerWarningSource _source;
    private readonly SharedCacheReadThrough _cache;

    public GetTriggerWarningsHandler(ITriggerWarningSource source, SharedCacheReadThrough cache)
    {
        _source = source;
        _cache = cache;
    }

    public static readonly TimeSpan KeptFor = TimeSpan.FromDays(30);

    public Task<TriggerWarningsResponse> HandleAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default) =>
        _cache.GetOrLoadCheckedAsync(
            CacheKey(tmdbId, mediaType),
            KeptFor,
            async token =>
            {
                var warnings = await _source.FindAsync(tmdbId, mediaType, token).ConfigureAwait(false);
                return new CacheLoad<TriggerWarningsResponse>(
                    new TriggerWarningsResponse { Warnings = warnings ?? [] },
                    IsComplete: warnings is not null);
            },
            ct: ct);

    private static string CacheKey(int tmdbId, MovieMediaType mediaType) =>
        $"trigger-warnings-v1:{(mediaType == MovieMediaType.Tv ? "tv" : "movie")}:{tmdbId}";
}
