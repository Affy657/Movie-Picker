using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Streaming;

namespace MoviePicker.Api.Infrastructure.MovieOfTheNight;

public sealed class StubStreamingLinkSource : IStreamingLinkSource
{
    private static readonly StreamingOffer[] StubNetflix =
        [new("netflix", StreamingOfferKind.Subscription, "https://www.netflix.com/", null, null, null)];

    public Task<IReadOnlyList<StreamingOffer>?> FindAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<StreamingOffer>?>(StubNetflix);
}
