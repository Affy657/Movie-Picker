using System.Net;
using Microsoft.Extensions.Caching.Memory;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using Moq.Protected;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Infrastructure.Tmdb;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Tmdb;

public sealed class TmdbMovieSearchPeopleTests
{
    private static readonly string[] CarpenterThenCharlie = ["John Carpenter", "Charlie Carpenter"];

    private static TmdbMovieSearch CreateSut(Func<HttpRequestMessage, HttpResponseMessage> route, List<Uri>? requested = null)
    {
        var handler = new Mock<HttpMessageHandler>();
        handler.Protected()
            .Setup<Task<HttpResponseMessage>>("SendAsync", ItExpr.IsAny<HttpRequestMessage>(), ItExpr.IsAny<CancellationToken>())
            .Returns<HttpRequestMessage, CancellationToken>((req, _) =>
            {
                requested?.Add(req.RequestUri!);
                return Task.FromResult(route(req));
            });
        return new TmdbMovieSearch(
            new HttpClient(handler.Object) { BaseAddress = new Uri("https://api.themoviedb.org") },
            Options.Create(new MoviePickerOptions { TmdbApiKey = "key" }),
            new MemoryCache(new MemoryCacheOptions()),
            new InMemorySharedCache(),
            new SingleFlight(),
            NullLogger<TmdbMovieSearch>.Instance);
    }

    private static HttpResponseMessage Json(string body) =>
        new(HttpStatusCode.OK) { Content = new StringContent(body) };

    [Fact]
    public async Task SearchPeopleAsync_ListsKnownPeople_WithTheirJobAndBestKnownTitle()
    {
        var requested = new List<Uri>();
        var sut = CreateSut(_ => Json("""
            {"results":[
              {"id":11770,"name":"John Carpenter","popularity":12.5,"known_for_department":"Directing","profile_path":"/jc.jpg",
               "known_for":[{"media_type":"movie","title":"Halloween"},{"media_type":"movie","title":"The Thing"}]},
              {"id":5,"name":"Obscure Carpenter","popularity":0.2,"known_for_department":"Acting","known_for":[]},
              {"id":6,"name":"Charlie Carpenter","popularity":3,"known_for_department":"Acting",
               "known_for":[{"media_type":"tv","name":"Le Mans"}]}
            ]}
            """), requested);

        var people = await sut.SearchPeopleAsync(" carpen ", CatalogLanguage.French);

        Assert.Equal(CarpenterThenCharlie, people.Select(person => person.Name));
        var carpenter = people[0];
        Assert.Equal(11770, carpenter.Id);
        Assert.True(carpenter.Directs);
        Assert.Equal("Halloween", carpenter.KnownFor);
        Assert.Equal("https://image.tmdb.org/t/p/w185/jc.jpg", carpenter.ProfileUrl);
        Assert.False(people[1].Directs);
        Assert.Equal("Le Mans", people[1].KnownFor);
        Assert.Null(people[1].ProfileUrl);
        Assert.Contains("query=carpen", Assert.Single(requested).Query, StringComparison.Ordinal);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  ca ")]
    public async Task SearchPeopleAsync_TooShortAQuery_AsksNothing(string query)
    {
        var requested = new List<Uri>();
        var sut = CreateSut(_ => Json("""{"results":[]}"""), requested);

        Assert.Empty(await sut.SearchPeopleAsync(query, CatalogLanguage.French));
        Assert.Empty(requested);
    }

    [Fact]
    public async Task GetPersonCreditsAsync_ListsTheTitlesThePersonPlayedInOrDirected_MostPopularFirst()
    {
        var requested = new List<Uri>();
        var sut = CreateSut(_ => Json("""
            {"id":11770,"name":"John Carpenter","known_for_department":"Directing","profile_path":"/jc.jpg",
             "combined_credits":{
               "cast":[{"id":1091,"media_type":"movie","title":"The Thing","release_date":"1982-06-25","popularity":40,"genre_ids":[27,878],"poster_path":"/thing.jpg"},
                       {"id":4194,"media_type":"tv","name":"Body Bags","first_air_date":"1993-08-08","popularity":2}],
               "crew":[{"id":1091,"media_type":"movie","title":"The Thing","release_date":"1982-06-25","popularity":40,"job":"Director"},
                       {"id":948,"media_type":"movie","title":"Halloween","release_date":"1978-10-24","popularity":60,"job":"Director","genre_ids":[27]},
                       {"id":10331,"media_type":"movie","title":"Halloween II","release_date":"1981-10-30","popularity":30,"job":"Producer"}]
             }}
            """), requested);

        var credits = await sut.GetPersonCreditsAsync(11770, CatalogLanguage.French);

        Assert.NotNull(credits);
        Assert.Equal("John Carpenter", credits.Person.Name);
        Assert.True(credits.Person.Directs);
        Assert.Equal([948, 1091, 4194], credits.Credits.Select(item => item.Id));
        Assert.Equal(MovieMediaType.Tv, credits.Credits[2].MediaType);
        Assert.Equal("1982", credits.Credits[1].Year);
        Assert.Equal([27, 878], credits.Credits[1].GenreIds);
        var asked = Assert.Single(requested);
        Assert.Equal("/3/person/11770", asked.AbsolutePath);
        Assert.Contains("append_to_response=combined_credits", asked.Query, StringComparison.Ordinal);
    }

    [Fact]
    public async Task GetPersonCreditsAsync_UnknownPerson_IsNull()
    {
        var sut = CreateSut(_ => new HttpResponseMessage(HttpStatusCode.NotFound));

        Assert.Null(await sut.GetPersonCreditsAsync(404404, CatalogLanguage.French));
    }
}
