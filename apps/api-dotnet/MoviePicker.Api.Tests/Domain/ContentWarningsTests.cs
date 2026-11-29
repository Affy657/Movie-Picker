using MoviePicker.Api.Domain.ContentWarnings;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class ContentWarningsTests
{
    private const int HorrorGenreId = 27;
    private const int ActionGenreId = 28;

    private static IReadOnlyList<ContentWarning> Classify(
        IReadOnlyDictionary<string, string>? ratings = null,
        IReadOnlyList<int>? genreIds = null,
        IReadOnlyList<string>? keywords = null) =>
        ContentWarningClassifier.Classify(
            new ContentSignals(
                ratings ?? new Dictionary<string, string>(),
                genreIds ?? [],
                keywords ?? []));

    [Theory]
    [InlineData("18")]
    [InlineData("-18")]
    public void FrenchEighteenRating_IsAdult(string rating)
    {
        Assert.Equal([ContentWarning.Adult], Classify(new Dictionary<string, string> { ["FR"] = rating }));
    }

    [Theory]
    [InlineData("GB", "18")]
    [InlineData("GB", "R18")]
    [InlineData("US", "NC-17")]
    [InlineData("DE", "18")]
    public void NoFrenchRating_FallsBackOnTheForeignAdultRatings(string region, string rating)
    {
        Assert.Equal([ContentWarning.Adult], Classify(new Dictionary<string, string> { [region] = rating }));
    }

    [Fact]
    public void FrenchRatingBelowEighteen_WinsOverAForeignAdultRating()
    {
        var ratings = new Dictionary<string, string> { ["FR"] = "16", ["GB"] = "18", ["US"] = "NC-17" };

        Assert.Empty(Classify(ratings));
    }

    [Theory]
    [InlineData("US", "R")]
    [InlineData("US", "TV-MA")]
    [InlineData("GB", "15")]
    [InlineData("DE", "16")]
    [InlineData("ES", "18")]
    public void OtherRatings_AreNotAdult(string region, string rating)
    {
        Assert.Empty(Classify(new Dictionary<string, string> { [region] = rating }));
    }

    [Fact]
    public void HorrorGenre_IsHorror()
    {
        Assert.Equal([ContentWarning.Horror], Classify(genreIds: [ActionGenreId, HorrorGenreId]));
    }

    [Theory]
    [InlineData("violence")]
    [InlineData("Graphic Violence")]
    [InlineData("gore")]
    [InlineData("torture")]
    [InlineData("brutality")]
    [InlineData("massacre")]
    public void ViolenceKeyword_IsViolence(string keyword)
    {
        Assert.Equal([ContentWarning.Violence], Classify(keywords: ["friendship", keyword]));
    }

    [Fact]
    public void UnrelatedKeywords_AreNotViolence()
    {
        Assert.Empty(Classify(keywords: ["murder mystery", "dream", "heist", "violin"]));
    }

    [Fact]
    public void EverySignal_ListsTheWarningsInAStableOrder()
    {
        var warnings = Classify(
            new Dictionary<string, string> { ["FR"] = "18" },
            [HorrorGenreId],
            ["gore"]);

        Assert.Equal([ContentWarning.Adult, ContentWarning.Violence, ContentWarning.Horror], warnings);
    }

    [Fact]
    public void NoSignal_HasNoWarning()
    {
        Assert.Empty(Classify(new Dictionary<string, string> { ["FR"] = "U" }, [ActionGenreId], []));
    }
}
