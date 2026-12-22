using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdTop;

public interface IGetLetterboxdTopHandler
{
    Task<LetterboxdTopResponse> HandleAsync(CatalogLanguage language, int? limit = null, CancellationToken ct = default);

    Task<LetterboxdTopRanksResponse> RanksAsync(CancellationToken ct = default);
}

public sealed class GetLetterboxdTopHandler : IGetLetterboxdTopHandler
{
    public static readonly TimeSpan RefreshTimeLimit = TimeSpan.FromSeconds(10);

    private readonly ILetterboxdTopRepository _repository;
    private readonly ILetterboxdTopRefresher _refresher;
    private readonly TimeProvider _clock;

    public GetLetterboxdTopHandler(ILetterboxdTopRepository repository, ILetterboxdTopRefresher refresher, TimeProvider clock)
    {
        _repository = repository;
        _refresher = refresher;
        _clock = clock;
    }

    public async Task<LetterboxdTopResponse> HandleAsync(
        CatalogLanguage language,
        int? limit = null,
        CancellationToken ct = default)
    {
        var ranking = await _repository.GetRankingAsync(ct);
        if (limit is null && _refresher.IsDue(ranking, LetterboxdTopRefreshTrigger.Visitor) && await RefreshedAsync())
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

    public async Task<LetterboxdTopRanksResponse> RanksAsync(CancellationToken ct = default)
    {
        var ranking = await _repository.GetRankingAsync(ct);
        return new LetterboxdTopRanksResponse
        {
            Ready = ranking is not null,
            Ranks = ranking is null
                ? []
                : [.. ranking.Entries.Select(entry => new LetterboxdTopRankResponse { Id = entry.Film.TmdbId, Rank = entry.Rank })]
        };
    }

    private async Task<bool> RefreshedAsync()
    {
        using var timeLimit = new CancellationTokenSource(RefreshTimeLimit, _clock);
        try
        {
            return await _refresher.RefreshAsync(LetterboxdTopRefreshTrigger.Visitor, timeLimit.Token)
                == LetterboxdTopRefreshOutcome.Published;
        }
        catch (OperationCanceledException) when (timeLimit.IsCancellationRequested)
        {
            return false;
        }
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
