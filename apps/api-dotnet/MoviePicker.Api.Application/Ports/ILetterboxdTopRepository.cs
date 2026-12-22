using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public interface ILetterboxdTopRepository
{
    Task<LetterboxdTopRanking?> GetRankingAsync(CancellationToken ct = default);

    Task SaveRankingAsync(LetterboxdTopRanking ranking, CancellationToken ct = default);

    Task<IReadOnlyDictionary<string, LetterboxdFilmRecord>> GetFilmsAsync(
        IReadOnlyCollection<string> slugs,
        CancellationToken ct = default);

    Task SaveFilmAsync(LetterboxdFilmRecord film, CancellationToken ct = default);
}
