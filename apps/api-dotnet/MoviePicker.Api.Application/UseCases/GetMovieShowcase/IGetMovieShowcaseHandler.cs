using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.GetMovieShowcase;

public sealed record MovieShowcaseQuery(
    string Section,
    string? Theme = null,
    IReadOnlyList<int>? GenreIds = null,
    int? CollectionId = null,
    string? Provider = null,
    int? SeedTmdbId = null,
    MovieMediaType SeedMediaType = MovieMediaType.Movie,
    int? PersonId = null,
    CatalogLanguage Language = CatalogLanguage.French)
{
    public string? Decade { get; init; }

    public bool Recent { get; init; }

    public string? Sort { get; init; }
}

public interface IGetMovieShowcaseHandler
{
    Task<MovieShowcaseListResponse> HandleAsync(MovieShowcaseQuery query, CancellationToken ct = default);

    Task<bool> RefreshAsync(MovieShowcaseQuery query, CancellationToken ct = default);
}

public interface IGetMovieCollectionsHandler
{
    Task<MovieCollectionListResponse> HandleAsync(CatalogLanguage language, CancellationToken ct = default);

    Task<bool> RefreshAsync(CatalogLanguage language, CancellationToken ct = default);
}

public interface IGetMovieShowcaseThemesHandler
{
    Task<MovieShowcaseThemeListResponse> HandleAsync(CatalogLanguage language, CancellationToken ct = default);
}
