using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.Observability;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Application.Observability;

public sealed class ApiMetricsTests
{
    [Theory]
    [InlineData(1, "up")]
    [InlineData(-1, "down")]
    public void RecordVote_CountsOneVoteWithItsDirection(int value, string direction)
    {
        using var recorder = new ApiMetricsRecorder();

        ApiMetrics.RecordVote(value);

        var vote = Assert.Single(recorder.Of(ApiMetrics.VotesInstrument));
        Assert.Equal(1, vote.Value);
        Assert.Equal(direction, vote.Tags[ApiMetrics.VoteDirectionTag]);
    }

    [Theory]
    [InlineData(WheelMode.WeightedByVotes, "weighted_by_votes")]
    [InlineData(WheelMode.StrictRandom, "strict_random")]
    public void RecordDraw_CountsOneDrawWithTheWheelMode(WheelMode mode, string expected)
    {
        using var recorder = new ApiMetricsRecorder();

        ApiMetrics.RecordDraw(mode);

        var draw = Assert.Single(recorder.Of(ApiMetrics.DrawsInstrument));
        Assert.Equal(1, draw.Value);
        Assert.Equal(expected, draw.Tags[ApiMetrics.DrawModeTag]);
    }

    [Theory]
    [InlineData("tmdb-enrich-v5:movie:FR:fr-FR:27205", true, "tmdb-enrich-v5", "hit")]
    [InlineData("streaming-links-v1:tv:1399", false, "streaming-links-v1", "miss")]
    [InlineData("no-separator", false, "no-separator", "miss")]
    [InlineData("tmdb-search-v1|fr-FR|movies|Inception: le rêve", false, "tmdb-search-v1", "miss")]
    [InlineData("Inception le rêve", true, "other", "hit")]
    [InlineData(":fr-FR", true, "other", "hit")]
    public void CacheLookup_CountsTheLookupByFamilyWithoutTheKey(string key, bool hit, string family, string result)
    {
        using var recorder = new ApiMetricsRecorder();

        CacheTelemetry.RecordLookup(key, hit);

        var lookup = Assert.Single(recorder.Of(ApiMetrics.CacheLookupsInstrument));
        Assert.Equal(family, lookup.Tags[ApiMetrics.CacheFamilyTag]);
        Assert.Equal(result, lookup.Tags[ApiMetrics.CacheResultTag]);
        Assert.Equal(2, lookup.Tags.Count);
    }
}
