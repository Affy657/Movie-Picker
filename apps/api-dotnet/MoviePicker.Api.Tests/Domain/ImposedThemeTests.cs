using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class ImposedThemeTests
{
    private const int Horror = 27;
    private const int Thriller = 53;
    private const int Comedy = 35;
    private const int ScienceFiction = 878;
    private const int TvSciFiAndFantasy = 10765;

    private static Movie Title(string year, params int[] genreIds) => new()
    {
        Id = "m1",
        Title = "The Thing",
        Year = year,
        GenreIds = genreIds
    };

    private static readonly ImposedTheme HorrorOrThrillerFromThe80s = new()
    {
        GenreIds = [Horror, Thriller],
        YearFrom = 1980,
        YearTo = 1989
    };

    [Fact]
    public void Admits_TitleWithOneOfTheGenresInThePeriod()
    {
        Assert.True(HorrorOrThrillerFromThe80s.Admits(Title("1982", Horror, ScienceFiction)));
        Assert.True(HorrorOrThrillerFromThe80s.Admits(Title("1989", Thriller)));
    }

    [Fact]
    public void Refuses_TitleWithNoneOfTheGenres() =>
        Assert.False(HorrorOrThrillerFromThe80s.Admits(Title("1984", Comedy)));

    [Theory]
    [InlineData("1979")]
    [InlineData("1990")]
    public void Refuses_TitleReleasedOutsideThePeriod(string year) =>
        Assert.False(HorrorOrThrillerFromThe80s.Admits(Title(year, Horror)));

    [Theory]
    [InlineData("")]
    [InlineData("n/a")]
    public void Admits_TitleWithoutAKnownReleaseYear(string year) =>
        Assert.True(HorrorOrThrillerFromThe80s.Admits(Title(year, Horror)));

    [Fact]
    public void Admits_TitleWithoutAnyKnownGenre() =>
        Assert.True(HorrorOrThrillerFromThe80s.Admits(Title("1982")));

    [Fact]
    public void Admits_SeriesGenreThatGroupsAnImposedFilmGenre()
    {
        var scienceFiction = new ImposedTheme { GenreIds = [ScienceFiction] };

        Assert.True(scienceFiction.Admits(Title("2016", TvSciFiAndFantasy) with { MediaType = MovieMediaType.Tv }));
    }

    [Fact]
    public void Admits_AnyGenre_WhenOnlyAPeriodIsImposed()
    {
        var from1995 = new ImposedTheme { YearFrom = 1995 };

        Assert.True(from1995.Admits(Title("2004", Comedy)));
        Assert.False(from1995.Admits(Title("1994", Comedy)));
    }

    [Fact]
    public void Admits_AnyPeriod_WhenOnlyGenresAreImposed()
    {
        var comedy = new ImposedTheme { GenreIds = [Comedy] };

        Assert.True(comedy.Admits(Title("1936", Comedy)));
    }

    [Fact]
    public void IsOffTheme_OnlyWhenTheNightImposesAThemeTheTitleMisses()
    {
        var comedy = Title("1972", Comedy);
        var themed = new Event { Config = new EventConfig { ImposedTheme = HorrorOrThrillerFromThe80s } };
        var free = new Event { Config = new EventConfig() };

        Assert.True(themed.IsOffTheme(comedy));
        Assert.False(themed.IsOffTheme(Title("1982", Horror)));
        Assert.False(free.IsOffTheme(comedy));
        Assert.False(new Event().IsOffTheme(comedy));
    }

    [Fact]
    public void LeavingOffThemeTitlesOutOfTheDraw_ExcludesOnlyTheTitlesThatMissTheTheme()
    {
        var themed = new Event { Config = new EventConfig { ImposedTheme = HorrorOrThrillerFromThe80s } };

        var screened = themed.LeavingOffThemeTitlesOutOfTheDraw([Title("1982", Horror), Title("1972", Comedy) with { Id = "m2" }]);

        Assert.False(screened[0].ExcludedFromWheel);
        Assert.True(screened[1].ExcludedFromWheel);
    }
    private static readonly ImposedPerson JohnCarpenter = new()
    {
        Id = 11770,
        Name = "John Carpenter",
        Directs = true,
        MovieIds = [1091, 790],
        SeriesIds = [4194]
    };

    private static Movie Credit(int tmdbId, MovieMediaType mediaType, string year = "1982", params int[] genreIds) => new()
    {
        Id = "m2",
        Title = "Credit",
        TmdbId = tmdbId,
        MediaType = mediaType,
        Year = year,
        GenreIds = genreIds
    };

    [Fact]
    public void Admits_OnlyTheTitlesOfTheImposedPerson()
    {
        var theme = new ImposedTheme { Person = JohnCarpenter };

        Assert.True(theme.Admits(Credit(1091, MovieMediaType.Movie)));
        Assert.True(theme.Admits(Credit(4194, MovieMediaType.Tv)));
        Assert.False(theme.Admits(Credit(4194, MovieMediaType.Movie)));
        Assert.False(theme.Admits(Credit(238, MovieMediaType.Movie)));
    }

    [Fact]
    public void Refuses_ATitleOfThePersonThatMissesTheGenresOrThePeriod()
    {
        var theme = HorrorOrThrillerFromThe80s with { Person = JohnCarpenter };

        Assert.True(theme.Admits(Credit(1091, MovieMediaType.Movie, "1982", Horror)));
        Assert.False(theme.Admits(Credit(1091, MovieMediaType.Movie, "1982", Comedy)));
        Assert.False(theme.Admits(Credit(790, MovieMediaType.Movie, "1995", Horror)));
    }

    [Fact]
    public void IsEmpty_IsFalse_WhenOnlyAPersonIsImposed() =>
        Assert.False(new ImposedTheme { Person = JohnCarpenter }.IsEmpty);
}
