using Microsoft.Extensions.Caching.Memory;
using Moq;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.People;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.People;

public sealed class SearchPeopleHandlerTests
{
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();

    private SearchPeopleHandler Sut() => new(_tmdb.Object);

    [Fact]
    public async Task HandleAsync_ListsThePeopleFound()
    {
        _tmdb.Setup(t => t.SearchPeopleAsync("carpen", CatalogLanguage.English, It.IsAny<CancellationToken>()))
            .ReturnsAsync([new TmdbPerson(11770, "John Carpenter", "https://image.tmdb.org/t/p/w185/jc.jpg", true, "Halloween")]);

        var res = await Sut().HandleAsync("carpen", CatalogLanguage.English);

        var person = Assert.Single(res.People);
        Assert.Equal(11770, person.Id);
        Assert.Equal("John Carpenter", person.Name);
        Assert.True(person.Directs);
        Assert.Equal("Halloween", person.KnownFor);
        Assert.Equal("https://image.tmdb.org/t/p/w185/jc.jpg", person.ProfileUrl);
    }

    [Fact]
    public async Task HandleAsync_NoQuery_FindsNobody()
    {
        var res = await Sut().HandleAsync(null, CatalogLanguage.French);

        Assert.Empty(res.People);
        _tmdb.VerifyNoOtherCalls();
    }

    [Fact]
    public async Task HandleAsync_TmdbDown_IsUnavailable()
    {
        _tmdb.Setup(t => t.SearchPeopleAsync(It.IsAny<string>(), It.IsAny<CatalogLanguage>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("down"));

        await Assert.ThrowsAsync<ServiceUnavailableException>(() => Sut().HandleAsync("carpen", CatalogLanguage.French));
    }
}

public sealed class GetPersonCreditsHandlerTests
{
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly GetPersonCreditsHandler _sut;

    public GetPersonCreditsHandlerTests() =>
        _sut = new GetPersonCreditsHandler(
            _tmdb.Object,
            new SharedCacheReadThrough(new MemoryCache(new MemoryCacheOptions()), new InMemorySharedCache(), new SingleFlight()));

    private void GivenCarpenter() =>
        _tmdb.Setup(t => t.GetPersonCreditsAsync(11770, CatalogLanguage.French, It.IsAny<CancellationToken>()))
            .ReturnsAsync(new TmdbPersonCredits(
                new TmdbPerson(11770, "John Carpenter", null, true),
                [
                    new TmdbSearchItem(1091, MovieMediaType.Movie, "The Thing", "1982", "https://image.tmdb.org/t/p/w154/thing.jpg", 8.1, GenreIds: [27, 878]),
                    new TmdbSearchItem(4194, MovieMediaType.Tv, "Body Bags", "1993", null)
                ]));

    [Fact]
    public async Task HandleAsync_ListsTheFilmographyOfThePerson()
    {
        GivenCarpenter();

        var res = await _sut.HandleAsync(11770, CatalogLanguage.French);

        Assert.Equal("John Carpenter", res!.Person.Name);
        Assert.True(res.Person.Directs);
        Assert.Equal(2, res.Credits.Count);
        var thing = res.Credits[0];
        Assert.Equal(1091, thing.Id);
        Assert.Equal("1982", thing.Year);
        Assert.Equal("https://image.tmdb.org/t/p/w154/thing.jpg", thing.PosterPath);
        Assert.Equal([27, 878], thing.GenreIds);
        Assert.Equal(MovieMediaType.Tv, res.Credits[1].MediaType);
    }

    [Fact]
    public async Task HandleAsync_AsksTmdbOnlyOnceForThePerson()
    {
        GivenCarpenter();

        await _sut.HandleAsync(11770, CatalogLanguage.French);
        await _sut.HandleAsync(11770, CatalogLanguage.French);

        _tmdb.Verify(t => t.GetPersonCreditsAsync(11770, CatalogLanguage.French, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_UnknownPerson_IsNull()
    {
        _tmdb.Setup(t => t.GetPersonCreditsAsync(404, CatalogLanguage.French, It.IsAny<CancellationToken>()))
            .ReturnsAsync((TmdbPersonCredits?)null);

        Assert.Null(await _sut.HandleAsync(404, CatalogLanguage.French));
    }

    [Fact]
    public async Task HandleAsync_TmdbDown_IsUnavailable()
    {
        _tmdb.Setup(t => t.GetPersonCreditsAsync(11770, CatalogLanguage.French, It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("down"));

        await Assert.ThrowsAsync<ServiceUnavailableException>(() => _sut.HandleAsync(11770, CatalogLanguage.French));
    }
}
