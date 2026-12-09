using MoviePicker.Api.Domain.ContentWarnings;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class AgeRatingTests
{
    private static int? RatingOf(params (string Region, string Rating)[] ratings) =>
        AgeRating.Of(ratings.ToDictionary(rating => rating.Region, rating => rating.Rating));

    [Theory]
    [InlineData("U", 0)]
    [InlineData("TP", 0)]
    [InlineData("10", 10)]
    [InlineData("-12", 12)]
    [InlineData("12", 12)]
    [InlineData("16", 16)]
    [InlineData("-18", 18)]
    [InlineData(" 18 ", 18)]
    public void FrenchRating_GivesTheMinimumAge(string rating, int expected)
    {
        Assert.Equal(expected, RatingOf(("FR", rating)));
    }

    [Theory]
    [InlineData("US", "G", 0)]
    [InlineData("US", "PG", 10)]
    [InlineData("US", "PG-13", 12)]
    [InlineData("US", "R", 16)]
    [InlineData("US", "NC-17", 18)]
    [InlineData("US", "TV-Y7", 10)]
    [InlineData("US", "TV-14", 16)]
    [InlineData("US", "TV-MA", 16)]
    [InlineData("GB", "U", 0)]
    [InlineData("GB", "12A", 12)]
    [InlineData("GB", "15", 16)]
    [InlineData("GB", "R18", 18)]
    [InlineData("DE", "6", 10)]
    [InlineData("DE", "16", 16)]
    public void NoFrenchRating_TakesTheForeignEquivalent(string region, string rating, int expected)
    {
        Assert.Equal(expected, RatingOf((region, rating)));
    }

    [Fact]
    public void SeveralForeignRatings_KeepTheStrictest()
    {
        Assert.Equal(16, RatingOf(("US", "PG-13"), ("GB", "15")));
    }

    [Fact]
    public void FrenchRating_WinsOverAStricterForeignOne()
    {
        Assert.Equal(12, RatingOf(("FR", "12"), ("GB", "18")));
    }

    [Fact]
    public void UnknownFrenchRating_FallsBackOnTheForeignOnes()
    {
        Assert.Equal(16, RatingOf(("FR", "NR"), ("US", "R")));
    }

    [Fact]
    public void NoKnownRating_IsUnrated()
    {
        Assert.Null(RatingOf(("ES", "18"), ("US", "NR"), ("FR", " ")));
    }

    [Theory]
    [InlineData(16, true)]
    [InlineData(12, true)]
    [InlineData(10, true)]
    [InlineData(0, true)]
    [InlineData(18, false)]
    [InlineData(14, false)]
    [InlineData(-1, false)]
    public void HostLimits_AreTheFourRatingsBelowAdult(int limit, bool allowed)
    {
        Assert.Equal(allowed, AgeRating.IsHostLimit(limit));
    }

    [Theory]
    [InlineData(16, 18, true)]
    [InlineData(16, 16, false)]
    [InlineData(0, 10, true)]
    [InlineData(0, 0, false)]
    [InlineData(12, null, false)]
    [InlineData(null, 18, false)]
    public void Exceeds_ComparesTheRatingWithTheLimit(int? limit, int? rating, bool expected)
    {
        Assert.Equal(expected, AgeRating.Exceeds(rating, limit));
    }
}
