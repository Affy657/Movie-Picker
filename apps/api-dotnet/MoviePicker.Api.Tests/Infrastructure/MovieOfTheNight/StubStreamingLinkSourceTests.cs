using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Streaming;
using MoviePicker.Api.Infrastructure.MovieOfTheNight;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.MovieOfTheNight;

public sealed class StubStreamingLinkSourceTests
{
    [Fact]
    public async Task FindAsync_AnyTitle_IsOnTheStubNetflix()
    {
        var offers = await new StubStreamingLinkSource().FindAsync(999_001, MovieMediaType.Movie);

        Assert.Equal([new StreamingOffer("netflix", StreamingOfferKind.Subscription, "https://www.netflix.com/", null, null, null)], offers);
    }
}
