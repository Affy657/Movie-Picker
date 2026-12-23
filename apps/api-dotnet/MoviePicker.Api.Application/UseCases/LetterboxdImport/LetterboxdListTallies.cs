using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public static class LetterboxdListTallies
{
    public static IReadOnlyList<LetterboxdListTally> Add(IReadOnlyList<LetterboxdListTally> lists, LetterboxdBatchResult batch)
    {
        var tallies = lists.Select(list => list.Target == batch.Written.Target ? Sum(list, batch.Written) : list).ToList();
        if (batch.RemovedFromWatchlist == 0)
            return tallies;

        var index = tallies.FindIndex(list => list.Target == LetterboxdImportTarget.Watchlist);
        if (index < 0)
            tallies.Add(new LetterboxdListTally(LetterboxdImportTarget.Watchlist) { Requested = false, Removed = batch.RemovedFromWatchlist });
        else
            tallies[index] = tallies[index] with { Removed = tallies[index].Removed + batch.RemovedFromWatchlist };
        return tallies;
    }

    public static LetterboxdSyncOutcome OutcomeOf(IReadOnlyList<LetterboxdListTally> lists)
    {
        var outcomes = lists.Select(ToOutcome).ToList();
        return new LetterboxdSyncOutcome(true, outcomes.Select(list => list.Error).FirstOrDefault(error => error is not null), outcomes);
    }

    private static LetterboxdListOutcome ToOutcome(LetterboxdListTally list) => new(
        list.Target,
        list.Added,
        list.Removed,
        list.UnmatchedTitles,
        list.PendingChoices,
        list.TotalOnLetterboxd,
        list.TotalTruncated)
    {
        Error = list.Error,
        Synced = list.Requested
    };

    private static LetterboxdListTally Sum(LetterboxdListTally list, LetterboxdListTally batch)
    {
        var offered = batch.PendingChoices.Take(LetterboxdImportLimits.MaxPendingChoices - list.PendingChoices.Count).ToList();
        return list with
        {
            Added = list.Added + batch.Added,
            AlreadyPresent = list.AlreadyPresent + batch.AlreadyPresent,
            UnmatchedTitles = [.. list.UnmatchedTitles, .. batch.UnmatchedTitles, .. batch.PendingChoices.Skip(offered.Count).Select(choice => choice.Title)],
            PendingChoices = [.. list.PendingChoices, .. offered]
        };
    }
}
