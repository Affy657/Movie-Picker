using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.Mongo;

public sealed class LetterboxdImportMapperTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 10, 0, 0, TimeSpan.Zero);

    private static LetterboxdBackgroundImport Stored(LetterboxdBackgroundImport import) =>
        LetterboxdImportMapper.ToImport(
            BsonSerializer.Deserialize<LetterboxdImportDocument>(LetterboxdImportMapper.ToDocument(import).ToBson()));

    private static LetterboxdBackgroundImport Import() => new()
    {
        Id = ObjectId.GenerateNewId().ToString(),
        UserId = ObjectId.GenerateNewId().ToString(),
        Kind = LetterboxdImportKind.Export,
        Status = LetterboxdImportStatus.Waiting,
        StartedAt = Now,
        UpdatedAt = Now
    };

    [Fact]
    public void AStoredImport_KeepsItsQueueItsTalliesAndItsDates()
    {
        var import = Import() with
        {
            Automatic = true,
            Username = "cinephile",
            Phase = LetterboxdImportPhase.Importing,
            Films =
            [
                new LetterboxdQueuedFilm(1, LetterboxdImportTarget.Watchlist, "Alien", "1979", string.Empty),
                new LetterboxdQueuedFilm(
                    2, LetterboxdImportTarget.Watched, "Dune", "2021", "dune", 9, new DateOnly(2026, 11, 12), 438631, KeepOnWatchlist: true)
            ],
            Done = 1,
            Total = 2,
            Lists =
            [
                new LetterboxdListTally(LetterboxdImportTarget.Watched)
                {
                    Added = 1,
                    Removed = 2,
                    AlreadyPresent = 3,
                    UnmatchedTitles = ["Un inconnu"],
                    PendingChoices = [Choice()],
                    DepartedSlugs = ["heat"],
                    TotalOnLetterboxd = 40,
                    TotalTruncated = 5,
                    Partial = true,
                    Error = "letterboxd_watched_incomplete"
                }
            ],
            Step = 4,
            Attempts = 2,
            LeaseUntil = Now.AddMinutes(2),
            NextAttemptAt = Now.AddMinutes(5),
            Error = "tmdb_unavailable",
            FinishedAt = Now.AddMinutes(9)
        };

        Assert.Equivalent(import, Stored(import), strict: true);
    }

    [Fact]
    public void AnImportJustStarted_HasNoLeaseNorEnd()
    {
        var stored = Stored(Import());

        Assert.Null(stored.LeaseUntil);
        Assert.Null(stored.NextAttemptAt);
        Assert.Null(stored.FinishedAt);
        Assert.Empty(stored.Films);
        Assert.Empty(stored.Lists);
    }

    private static LetterboxdImportRowResponse Choice() => new()
    {
        RowIndex = 7,
        Title = "Solaris",
        Year = "1972",
        LetterboxdSlug = "solaris",
        Target = LetterboxdImportTarget.Watched,
        Rating = 8,
        WatchedOn = new DateOnly(2026, 1, 2),
        Candidates =
        [
            new LetterboxdImportCandidateResponse
            {
                TmdbId = 593,
                MediaType = MovieMediaType.Movie,
                Title = "Solaris",
                Year = "1972",
                PosterPath = "/p.jpg",
                VoteAverage = 7.7,
                GenreIds = [18, 878],
                RuntimeMinutes = 167
            }
        ]
    };
}
