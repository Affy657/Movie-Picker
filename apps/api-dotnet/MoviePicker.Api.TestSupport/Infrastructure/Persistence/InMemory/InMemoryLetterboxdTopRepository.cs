using System.Collections.Concurrent;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryLetterboxdTopRepository : ILetterboxdTopRepository
{
    private readonly ConcurrentDictionary<string, LetterboxdFilmRecord> _films = new(StringComparer.Ordinal);
    private LetterboxdTopRanking? _ranking;

    private int _filmWrites;

    public int FilmWrites => Volatile.Read(ref _filmWrites);

    public Task<LetterboxdTopRanking?> GetRankingAsync(CancellationToken ct = default) =>
        Task.FromResult(Volatile.Read(ref _ranking));

    public Task SaveRankingAsync(LetterboxdTopRanking ranking, CancellationToken ct = default)
    {
        Volatile.Write(ref _ranking, ranking);
        return Task.CompletedTask;
    }

    public Task<IReadOnlyDictionary<string, LetterboxdFilmRecord>> GetFilmsAsync(
        IReadOnlyCollection<string> slugs,
        CancellationToken ct = default)
    {
        IReadOnlyDictionary<string, LetterboxdFilmRecord> found = slugs
            .Distinct(StringComparer.Ordinal)
            .Where(_films.ContainsKey)
            .ToDictionary(slug => slug, slug => _films[slug], StringComparer.Ordinal);
        return Task.FromResult(found);
    }

    public Task SaveFilmAsync(LetterboxdFilmRecord film, CancellationToken ct = default)
    {
        _films[film.Slug] = film;
        Interlocked.Increment(ref _filmWrites);
        return Task.CompletedTask;
    }
}
