using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public static class LetterboxdListStatus
{
    private static readonly Dictionary<LetterboxdImportTarget, string> UnreadErrors = new()
    {
        [LetterboxdImportTarget.Watchlist] = ErrorCodes.LetterboxdWatchlistIncomplete,
        [LetterboxdImportTarget.Watched] = ErrorCodes.LetterboxdWatchedIncomplete
    };

    public static string UnreadError(LetterboxdImportTarget list) => UnreadErrors[list];

    public static IReadOnlyList<LetterboxdImportTarget> EnabledListsOf(User user) =>
        Enum.GetValues<LetterboxdImportTarget>().Where(list => IsEnabled(user, list)).ToList();

    public static LetterboxdListSync? Of(User user, LetterboxdImportTarget list) =>
        user.LetterboxdListSyncs.GetValueOrDefault(list);

    public static DateTimeOffset? LastSyncAtOf(User user) =>
        user.LetterboxdListSyncs.Values.Max(sync => (DateTimeOffset?)sync.At);

    public static string? LastErrorOf(User user) =>
        EnabledListsOf(user)
            .Select(list => Of(user, list)?.Error)
            .FirstOrDefault(error => error is not null);

    private static bool IsEnabled(User user, LetterboxdImportTarget list) =>
        list == LetterboxdImportTarget.Watched ? user.LetterboxdSyncWatched : user.LetterboxdSyncWatchlist;
}
