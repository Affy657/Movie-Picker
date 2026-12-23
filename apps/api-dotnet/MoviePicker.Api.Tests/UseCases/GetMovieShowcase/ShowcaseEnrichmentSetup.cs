using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Tests.UseCases.GetMovieShowcase;

internal static class ShowcaseEnrichmentSetup
{
    public static void GivenEnrichments(this Mock<ITmdbMovieSearch> tmdb, Func<int, TmdbMovieEnrichment?> enrichmentOf) =>
        tmdb.Setup(t => t.GetEnrichmentsAsync(
                It.IsAny<IReadOnlyCollection<(int TmdbId, MovieMediaType MediaType)>>(),
                It.IsAny<string>(),
                It.IsAny<CatalogLanguage>(),
                It.IsAny<CancellationToken>()))
            .ReturnsAsync((IReadOnlyCollection<(int TmdbId, MovieMediaType MediaType)> films, string _, CatalogLanguage _, CancellationToken _) =>
                films.ToDictionary(film => film, film => enrichmentOf(film.TmdbId)));
}
