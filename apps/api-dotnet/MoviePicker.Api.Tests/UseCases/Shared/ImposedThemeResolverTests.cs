using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Shared;

public sealed class ImposedThemeResolverTests
{
    private const int Carpenter = 11770;

    private static readonly int[] CarpenterFilms = [948, 1091];
    private static readonly int[] CarpenterSeries = [4194];

    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly ImposedThemeResolver _sut;

    public ImposedThemeResolverTests() => _sut = new ImposedThemeResolver(_tmdb.Object);

    private void GivenCarpenterOnTmdb() =>
        _tmdb.Setup(t => t.GetPersonCreditsAsync(Carpenter, CatalogLanguage.French, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new TmdbPersonCredits(
                new TmdbPerson(Carpenter, "John Carpenter", "https://image.tmdb.org/t/p/w185/jc.jpg", true),
                [
                    new TmdbSearchItem(948, MovieMediaType.Movie, "Halloween", "1978", null),
                    new TmdbSearchItem(4194, MovieMediaType.Tv, "Body Bags", "1993", null),
                    new TmdbSearchItem(1091, MovieMediaType.Movie, "The Thing", "1982", null)
                ]));

    [Fact]
    public async Task ResolveAsync_NoRequest_ImposesNothing() =>
        Assert.Null(await _sut.ResolveAsync(null, null));

    [Fact]
    public async Task ResolveAsync_EmptyRequest_LiftsTheTheme() =>
        Assert.Null(await _sut.ResolveAsync(new ImposedThemeRequest(), null));

    [Fact]
    public async Task ResolveAsync_GenresAndPeriod_AskNothingOfTmdb()
    {
        var theme = await _sut.ResolveAsync(new ImposedThemeRequest { GenreIds = [27, 27], YearFrom = 1980 }, null);

        Assert.Equal([27], theme!.GenreIds);
        Assert.Null(theme.Person);
        _tmdb.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task ResolveAsync_Person_KeepsTheTitlesOfItsFilmography()
    {
        GivenCarpenterOnTmdb();

        var theme = await _sut.ResolveAsync(new ImposedThemeRequest { PersonId = Carpenter }, null);

        var person = theme!.Person!;
        Assert.Equal("John Carpenter", person.Name);
        Assert.True(person.Directs);
        Assert.Equal("https://image.tmdb.org/t/p/w185/jc.jpg", person.ProfileUrl);
        Assert.Equal(CarpenterFilms, person.MovieIds);
        Assert.Equal(CarpenterSeries, person.SeriesIds);
    }

    [Fact]
    public async Task ResolveAsync_SamePersonAsBefore_KeepsTheFilmographyAlreadyKnown()
    {
        var current = new ImposedTheme { Person = new ImposedPerson { Id = Carpenter, Name = "John Carpenter", MovieIds = [948] } };

        var theme = await _sut.ResolveAsync(new ImposedThemeRequest { GenreIds = [27], PersonId = Carpenter }, current);

        Assert.Same(current.Person, theme!.Person);
        _tmdb.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task ResolveAsync_UnknownPerson_IsRefused()
    {
        _tmdb.Setup(t => t.GetPersonCreditsAsync(404, CatalogLanguage.French, It.IsAny<CancellationToken>()))
            .ReturnsAsync((TmdbPersonCredits?)null);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            _sut.ResolveAsync(new ImposedThemeRequest { PersonId = 404 }, null));

        Assert.Equal(ErrorCodes.ImposedThemeInvalid, ex.Reason);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-3)]
    public async Task ResolveAsync_InvalidPersonId_IsRefused(int personId)
    {
        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            _sut.ResolveAsync(new ImposedThemeRequest { PersonId = personId }, null));

        Assert.Equal(ErrorCodes.ImposedThemeInvalid, ex.Reason);
        _tmdb.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task ResolveAsync_TmdbDown_CannotCheckThePerson()
    {
        _tmdb.Setup(t => t.GetPersonCreditsAsync(Carpenter, CatalogLanguage.French, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("down"));

        var ex = await Assert.ThrowsAsync<ServiceUnavailableException>(() =>
            _sut.ResolveAsync(new ImposedThemeRequest { PersonId = Carpenter }, null));

        Assert.Equal(ErrorCodes.ImposedThemeUnchecked, ex.Reason);
    }

    [Fact]
    public async Task ResolveAsync_TooManyGenres_IsRefusedBeforeAskingTmdb()
    {
        await Assert.ThrowsAsync<BadRequestException>(() =>
            _sut.ResolveAsync(new ImposedThemeRequest { GenreIds = [27, 53, 35, 18], PersonId = Carpenter }, null));

        _tmdb.VerifyNoOtherCalls();
    }
}
