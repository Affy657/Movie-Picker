using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public sealed class LetterboxdDepartures
{
    private readonly IWatchlistRepository _watchlist;
    private readonly IWatchedTitleRepository _watched;

    public LetterboxdDepartures(IWatchlistRepository watchlist, IWatchedTitleRepository watched)
    {
        _watchlist = watchlist;
        _watched = watched;
    }

    public async Task<LetterboxdListTally> RemoveAsync(string userId, LetterboxdListTally list, CancellationToken ct)
    {
        if (list.DepartedSlugs.Count == 0)
            return list;

        var departed = list.DepartedSlugs.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var removed = list.Target == LetterboxdImportTarget.Watched
            ? await RemoveWatchedAsync(userId, departed, ct)
            : await RemoveFromWatchlistAsync(userId, departed, ct);
        return list with { Removed = list.Removed + removed, DepartedSlugs = [] };
    }

    private async Task<int> RemoveWatchedAsync(string userId, HashSet<string> departed, CancellationToken ct)
    {
        var ids = (await _watched.ListByOwnerAsync(userId, ct))
            .Where(entry => entry.Origin == WatchedOrigin.Letterboxd && HasLeft(entry.LetterboxdSlug, departed))
            .Select(entry => entry.Id)
            .ToList();
        return ids.Count == 0 ? 0 : (int)await _watched.RemoveFromLetterboxdAsync(userId, ids, ct);
    }

    private async Task<int> RemoveFromWatchlistAsync(string userId, HashSet<string> departed, CancellationToken ct)
    {
        var removed = 0;
        foreach (var item in (await _watchlist.ListByUserIdAsync(userId, int.MaxValue, ct)).Where(item => HasLeft(item.LetterboxdSlug, departed)))
        {
            if (await _watchlist.RemoveAsync(userId, item.TmdbId, item.MediaType, ct))
                removed++;
        }

        return removed;
    }

    private static bool HasLeft(string? slug, HashSet<string> departed) => slug is { Length: > 0 } && departed.Contains(slug);
}
