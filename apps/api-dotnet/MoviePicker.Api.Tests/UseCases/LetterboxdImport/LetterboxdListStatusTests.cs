using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.LetterboxdImport;

public sealed class LetterboxdListStatusTests
{
    private static readonly DateTimeOffset Monday = new(2026, 12, 21, 9, 0, 0, TimeSpan.Zero);
    private static readonly DateTimeOffset Tuesday = Monday.AddDays(1);

    private static User Account(LetterboxdListSync? watchlist, LetterboxdListSync? watched)
    {
        var syncs = new Dictionary<LetterboxdImportTarget, LetterboxdListSync>();
        if (watchlist is not null)
            syncs[LetterboxdImportTarget.Watchlist] = watchlist;
        if (watched is not null)
            syncs[LetterboxdImportTarget.Watched] = watched;
        return new User { Id = "u1", LetterboxdUsername = "camille", LetterboxdListSyncs = syncs };
    }

    [Fact]
    public void LastSyncAtOf_IsTheDateOfTheListSyncedLast()
    {
        Assert.Equal(Tuesday, LetterboxdListStatus.LastSyncAtOf(Account(new(Tuesday, null), new(Monday, null))));
        Assert.Equal(Monday, LetterboxdListStatus.LastSyncAtOf(Account(null, new(Monday, null))));
        Assert.Null(LetterboxdListStatus.LastSyncAtOf(Account(null, null)));
    }

    [Fact]
    public void LastErrorOf_IsTheFirstErrorOfTheListsSwitchedOn()
    {
        var bothFailed = Account(
            new(Monday, ErrorCodes.LetterboxdWatchlistIncomplete),
            new(Tuesday, ErrorCodes.LetterboxdWatchedIncomplete));

        Assert.Equal(ErrorCodes.LetterboxdWatchlistIncomplete, LetterboxdListStatus.LastErrorOf(bothFailed));
        Assert.Equal(ErrorCodes.LetterboxdWatchedIncomplete, LetterboxdListStatus.LastErrorOf(bothFailed with { LetterboxdSyncWatchlist = false }));
        Assert.Null(LetterboxdListStatus.LastErrorOf(Account(new(Monday, null), new(Tuesday, null))));
    }
}
