using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdTop;

public interface IGetLetterboxdTopHandler
{
    Task<LetterboxdTopResponse> HandleAsync(CatalogLanguage language, int? limit = null, CancellationToken ct = default);
}

public sealed class GetLetterboxdTopHandler : IGetLetterboxdTopHandler
{
    public const int FilmBudgetPerRequest = 40;

    private readonly ILetterboxdTopRepository _repository;
    private readonly ILetterboxdTopRefresher _refresher;

    public GetLetterboxdTopHandler(ILetterboxdTopRepository repository, ILetterboxdTopRefresher refresher)
    {
        _repository = repository;
        _refresher = refresher;
    }

    public async Task<LetterboxdTopResponse> HandleAsync(
        CatalogLanguage language,
        int? limit = null,
        CancellationToken ct = default)
    {
        var ranking = await _repository.GetRankingAsync(ct);
        if (_refresher.IsStale(ranking)
            && await _refresher.RefreshIfStaleAsync(FilmBudgetPerRequest, ct) == LetterboxdTopRefreshOutcome.Published)
            ranking = await _repository.GetRankingAsync(ct);

        return new LetterboxdTopResponse
        {
            Ready = ranking is not null,
            UpdatedAt = ranking?.ListUpdatedAt,
            Url = LetterboxdTopRanking.ListUrl,
            Items = ranking is null
                ? []
                : [.. ranking.Entries.Take(limit ?? ranking.Entries.Count).Select(entry => ItemOf(entry, language))]
        };
    }

    private static MovieShowcaseItemResponse ItemOf(LetterboxdTopEntry entry, CatalogLanguage language)
    {
        var title = entry.Film.TitleIn(language);
        return new MovieShowcaseItemResponse
        {
            Id = entry.Film.TmdbId,
            MediaType = MovieMediaType.Movie,
            Title = title.Title,
            Year = entry.Film.Year,
            PosterPath = title.PosterPath,
            VoteAverage = entry.Film.VoteAverage,
            RuntimeMinutes = entry.Film.RuntimeMinutes,
            GenreIds = entry.Film.GenreIds,
            Rank = entry.Rank
        };
    }
}

public static class LetterboxdTopFilmLanguage
{
    public static LetterboxdTopTitle TitleIn(this LetterboxdTopFilm film, CatalogLanguage language) =>
        language == CatalogLanguage.English && film.English.Title.Length > 0 ? film.English : film.French;
}
