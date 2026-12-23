using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence;

public abstract class LetterboxdImportRepositoryContract
{
    private static readonly DateTimeOffset Now = new(2026, 12, 23, 10, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Lease = Now.AddMinutes(2);

    protected abstract ILetterboxdImportRepository Imports { get; }

    private static string NewUserId() => Guid.NewGuid().ToString("N")[..24];

    private static LetterboxdBackgroundImport Import(string userId, LetterboxdImportKind kind = LetterboxdImportKind.Sync) => new()
    {
        UserId = userId,
        Kind = kind,
        Automatic = true,
        Username = "cinephile",
        Status = LetterboxdImportStatus.Running,
        Phase = LetterboxdImportPhase.Importing,
        Films =
        [
            new LetterboxdQueuedFilm(1, LetterboxdImportTarget.Watchlist, "Alien", "1979", "alien"),
            new LetterboxdQueuedFilm(
                2, LetterboxdImportTarget.Watched, "Dune", "2021", "dune", 9, new DateOnly(2026, 11, 12), 438631, KeepOnWatchlist: true)
        ],
        Total = 2,
        Lists =
        [
            new LetterboxdListTally(LetterboxdImportTarget.Watched)
            {
                Added = 1,
                Removed = 2,
                AlreadyPresent = 3,
                Requested = false,
                UnmatchedTitles = ["Un inconnu"],
                DepartedSlugs = ["heat"],
                TotalOnLetterboxd = 40,
                TotalTruncated = 5,
                Partial = true,
                Error = "letterboxd_watched_incomplete",
                PendingChoices =
                [
                    Choice(7),
                    Choice(9)
                ]
            }
        ],
        StartedAt = Now,
        UpdatedAt = Now
    };

    private static LetterboxdImportRowResponse Choice(int row) => new()
    {
        RowIndex = row,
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

    private async Task<LetterboxdBackgroundImport> AddedAsync(string userId, LetterboxdImportKind kind = LetterboxdImportKind.Sync)
    {
        var added = await Imports.AddAsync(Import(userId, kind));
        Assert.NotNull(added);
        return added;
    }

    private async Task<LetterboxdBackgroundImport> ClaimedAsync(string id, int step = 1)
    {
        var claimed = await Imports.ClaimStepAsync(id, step, Now, Lease);
        Assert.NotNull(claimed);
        return claimed;
    }

    [Fact]
    public async Task AddAsync_KeepsOneImportPerUserAndKind()
    {
        var userId = NewUserId();
        await AddedAsync(userId);

        Assert.Null(await Imports.AddAsync(Import(userId)));
        await AddedAsync(userId, LetterboxdImportKind.Export);
        await AddedAsync(NewUserId());
    }

    [Fact]
    public async Task ClaimStepAsync_GivesTheWholeImport()
    {
        var added = await AddedAsync(NewUserId());

        var claimed = await ClaimedAsync(added.Id);

        Assert.Equivalent(added with { LeaseUntil = Lease }, claimed, strict: true);
    }

    [Fact]
    public async Task Progress_LeavesTheFilmsOut()
    {
        var userId = NewUserId();
        var added = await AddedAsync(userId);

        var expected = added with { Films = [] };
        Assert.Equivalent(expected, await Imports.GetProgressAsync(added.Id), strict: true);
        Assert.Equivalent(expected, Assert.Single(await Imports.ListProgressByUserIdAsync(userId)), strict: true);
        Assert.Null(await Imports.GetProgressAsync(NewUserId()));
    }

    [Fact]
    public async Task ClaimStepAsync_OneRunAtATime_UntilTheLeaseEnds()
    {
        var added = await AddedAsync(NewUserId());
        await ClaimedAsync(added.Id);

        Assert.Null(await Imports.ClaimStepAsync(added.Id, 1, Now.AddMinutes(1), Lease.AddMinutes(1)));
        Assert.NotNull(await Imports.ClaimStepAsync(added.Id, 1, Lease, Lease.AddMinutes(2)));
    }

    [Fact]
    public async Task ClaimStepAsync_AnotherStepOrAFinishedImport_GivesNothing()
    {
        var added = await AddedAsync(NewUserId());
        Assert.Null(await Imports.ClaimStepAsync(added.Id, 2, Now, Lease));

        var claimed = await ClaimedAsync(added.Id);
        Assert.True(await Imports.SaveQueueAsync(
            claimed with { Status = LetterboxdImportStatus.Succeeded, LeaseUntil = null, Films = [] }, Lease));

        Assert.Null(await Imports.ClaimStepAsync(added.Id, 1, Now, Lease));
    }

    [Fact]
    public async Task SaveProgressAsync_MovesTheImportOn_WithoutTouchingTheFilms()
    {
        var added = await AddedAsync(NewUserId());
        var claimed = await ClaimedAsync(added.Id);
        var moved = claimed with
        {
            Status = LetterboxdImportStatus.Waiting,
            Done = 1,
            Step = 2,
            Attempts = 1,
            LeaseUntil = null,
            NextAttemptAt = Now.AddMinutes(5),
            UpdatedAt = Now.AddMinutes(1),
            Films = []
        };

        Assert.True(await Imports.SaveProgressAsync(moved, Lease));

        var next = await ClaimedAsync(added.Id, step: 2);
        Assert.Equivalent(moved with { Films = added.Films, LeaseUntil = Lease, UpdatedAt = Now }, next, strict: true);
    }

    [Fact]
    public async Task Save_AfterTheLeaseWentToAnotherRun_IsRefused()
    {
        var added = await AddedAsync(NewUserId());
        var late = await ClaimedAsync(added.Id);
        await Imports.ClaimStepAsync(added.Id, 1, Lease, Lease.AddMinutes(2));

        Assert.False(await Imports.SaveProgressAsync(late with { Done = 2 }, Lease));
        Assert.False(await Imports.SaveQueueAsync(late with { Done = 2 }, Lease));
        Assert.Equal(0, (await Imports.GetProgressAsync(added.Id))!.Done);
    }

    [Fact]
    public async Task RemovePendingChoicesAsync_OnlyTakesTheRowsOfAFinishedImport()
    {
        var userId = NewUserId();
        var added = await AddedAsync(userId);
        await Imports.RemovePendingChoicesAsync(userId, LetterboxdImportKind.Sync, [7]);
        Assert.Equal(2, (await Imports.GetProgressAsync(added.Id))!.Lists[0].PendingChoices.Count);

        var claimed = await ClaimedAsync(added.Id);
        await Imports.SaveQueueAsync(claimed with { Status = LetterboxdImportStatus.Succeeded, LeaseUntil = null }, Lease);
        await Imports.RemovePendingChoicesAsync(userId, LetterboxdImportKind.Export, [7]);
        await Imports.RemovePendingChoicesAsync(userId, LetterboxdImportKind.Sync, [7]);

        var left = Assert.Single((await Imports.GetProgressAsync(added.Id))!.Lists[0].PendingChoices);
        Assert.Equal(9, left.RowIndex);
    }

    [Fact]
    public async Task RemoveAndDelete_OnlyTouchTheImportsAskedFor()
    {
        var userId = NewUserId();
        var sync = await AddedAsync(userId);
        await AddedAsync(userId, LetterboxdImportKind.Export);
        var other = await AddedAsync(NewUserId());

        Assert.True(await Imports.RemoveAsync(sync.Id));
        Assert.False(await Imports.RemoveAsync(sync.Id));
        Assert.Equal(1, await Imports.DeleteByUserIdAsync(userId));

        Assert.Empty(await Imports.ListProgressByUserIdAsync(userId));
        Assert.NotNull(await Imports.GetProgressAsync(other.Id));
    }
}
