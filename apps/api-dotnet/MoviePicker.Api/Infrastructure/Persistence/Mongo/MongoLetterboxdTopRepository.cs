using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoLetterboxdTopRepository : ILetterboxdTopRepository
{
    public const string RankingCollectionName = "letterboxd_top";
    public const string FilmCollectionName = "letterboxd_films";
    public const string RankingId = "top-500";

    private readonly TransactionalCollection<LetterboxdTopDocument> _rankings;
    private readonly TransactionalCollection<LetterboxdFilmDocument> _films;

    public MongoLetterboxdTopRepository(MongoCollectionFactory collections)
    {
        _rankings = collections.GetCollection<LetterboxdTopDocument>(RankingCollectionName);
        _films = collections.GetCollection<LetterboxdFilmDocument>(FilmCollectionName);
    }

    public async Task<LetterboxdTopRanking?> GetRankingAsync(CancellationToken ct = default)
    {
        var doc = await _rankings.Find(Builders<LetterboxdTopDocument>.Filter.Eq(x => x.Id, RankingId)).FirstOrDefaultAsync(ct);
        if (doc is null)
            return null;

        DateTimeOffset? listUpdatedAt = doc.ListUpdatedAt is { } stored ? Utc(stored) : null;
        return new LetterboxdTopRanking(
            listUpdatedAt,
            Utc(doc.RefreshedAt),
            [.. doc.Entries.Select(entry => new LetterboxdTopEntry(entry.Rank, entry.Slug, ToDomain(entry.Film)))]);
    }

    public Task SaveRankingAsync(LetterboxdTopRanking ranking, CancellationToken ct = default) =>
        _rankings.ReplaceOneAsync(
            Builders<LetterboxdTopDocument>.Filter.Eq(x => x.Id, RankingId),
            new LetterboxdTopDocument
            {
                Id = RankingId,
                ListUpdatedAt = ranking.ListUpdatedAt?.UtcDateTime,
                RefreshedAt = ranking.RefreshedAt.UtcDateTime,
                Entries =
                [
                    .. ranking.Entries.Select(entry => new LetterboxdTopEntryDocument
                    {
                        Rank = entry.Rank,
                        Slug = entry.Slug,
                        Film = ToDocument(entry.Film)
                    })
                ]
            },
            new ReplaceOptions { IsUpsert = true },
            ct);

    public async Task<IReadOnlyDictionary<string, LetterboxdFilmRecord>> GetFilmsAsync(
        IReadOnlyCollection<string> slugs,
        CancellationToken ct = default)
    {
        if (slugs.Count == 0)
            return new Dictionary<string, LetterboxdFilmRecord>(StringComparer.Ordinal);

        var docs = await _films.Find(Builders<LetterboxdFilmDocument>.Filter.In(x => x.Id, slugs.Distinct(StringComparer.Ordinal))).ToListAsync(ct);
        return docs.ToDictionary(
            doc => doc.Id,
            doc => new LetterboxdFilmRecord(doc.Id, doc.Film is null ? null : ToDomain(doc.Film), Utc(doc.CheckedAt)),
            StringComparer.Ordinal);
    }

    public Task SaveFilmAsync(LetterboxdFilmRecord film, CancellationToken ct = default) =>
        _films.ReplaceOneAsync(
            Builders<LetterboxdFilmDocument>.Filter.Eq(x => x.Id, film.Slug),
            new LetterboxdFilmDocument
            {
                Id = film.Slug,
                Film = film.Film is null ? null : ToDocument(film.Film),
                CheckedAt = film.CheckedAt.UtcDateTime
            },
            new ReplaceOptions { IsUpsert = true },
            ct);

    private static DateTimeOffset Utc(DateTime stored) =>
        new(DateTime.SpecifyKind(stored, DateTimeKind.Utc));

    private static LetterboxdTopFilm ToDomain(LetterboxdTopFilmDocument doc) => new()
    {
        TmdbId = doc.TmdbId,
        Year = doc.Year,
        VoteAverage = doc.VoteAverage,
        RuntimeMinutes = doc.RuntimeMinutes,
        GenreIds = [.. doc.GenreIds],
        French = new LetterboxdTopTitle(doc.FrenchTitle, doc.FrenchPosterPath),
        English = new LetterboxdTopTitle(doc.EnglishTitle, doc.EnglishPosterPath)
    };

    private static LetterboxdTopFilmDocument ToDocument(LetterboxdTopFilm film) => new()
    {
        TmdbId = film.TmdbId,
        Year = film.Year,
        VoteAverage = film.VoteAverage,
        RuntimeMinutes = film.RuntimeMinutes,
        GenreIds = [.. film.GenreIds],
        FrenchTitle = film.French.Title,
        FrenchPosterPath = film.French.PosterPath,
        EnglishTitle = film.English.Title,
        EnglishPosterPath = film.English.PosterPath
    };
}
