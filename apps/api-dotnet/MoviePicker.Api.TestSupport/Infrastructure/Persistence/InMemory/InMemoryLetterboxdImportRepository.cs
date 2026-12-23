using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryLetterboxdImportRepository : ILetterboxdImportRepository
{
    private readonly Dictionary<string, LetterboxdBackgroundImport> _store = new(StringComparer.Ordinal);
    private readonly Lock _gate = new();

    public Task<LetterboxdBackgroundImport?> AddAsync(LetterboxdBackgroundImport import, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_store.Values.Any(stored => stored.UserId == import.UserId && stored.Kind == import.Kind))
                return Task.FromResult<LetterboxdBackgroundImport?>(null);
            var added = import with { Id = Guid.NewGuid().ToString("N")[..24] };
            _store[added.Id] = added;
            return Task.FromResult<LetterboxdBackgroundImport?>(added);
        }
    }

    public Task<IReadOnlyList<LetterboxdBackgroundImport>> ListProgressByUserIdAsync(string userId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            return Task.FromResult<IReadOnlyList<LetterboxdBackgroundImport>>(
                [.. _store.Values.Where(import => import.UserId == userId).Select(WithoutFilms)]);
        }
    }

    public Task<LetterboxdBackgroundImport?> GetProgressAsync(string id, CancellationToken ct = default)
    {
        lock (_gate)
            return Task.FromResult(_store.TryGetValue(id, out var import) ? WithoutFilms(import) : null);
    }

    public Task<LetterboxdBackgroundImport?> ClaimStepAsync(
        string id,
        int step,
        DateTimeOffset now,
        DateTimeOffset leaseUntil,
        CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (!_store.TryGetValue(id, out var import) || !import.IsActive || import.Step != step || import.LeaseUntil > now)
                return Task.FromResult<LetterboxdBackgroundImport?>(null);
            var claimed = import with { LeaseUntil = leaseUntil, UpdatedAt = now };
            _store[id] = claimed;
            return Task.FromResult<LetterboxdBackgroundImport?>(claimed);
        }
    }

    public Task<bool> SaveQueueAsync(LetterboxdBackgroundImport import, DateTimeOffset heldLease, CancellationToken ct = default) =>
        Task.FromResult(Save(import, heldLease, _ => import));

    public Task<bool> SaveProgressAsync(LetterboxdBackgroundImport import, DateTimeOffset heldLease, CancellationToken ct = default) =>
        Task.FromResult(Save(import, heldLease, stored => import with { Films = stored.Films }));

    public Task RemovePendingChoicesAsync(
        string userId,
        LetterboxdImportKind kind,
        IReadOnlyCollection<int> rowIndexes,
        CancellationToken ct = default)
    {
        lock (_gate)
        {
            foreach (var import in _store.Values.Where(import => import.UserId == userId && import.Kind == kind && !import.IsActive).ToList())
            {
                _store[import.Id] = import with
                {
                    Lists = [.. import.Lists.Select(list => list with
                    {
                        PendingChoices = [.. list.PendingChoices.Where(choice => !rowIndexes.Contains(choice.RowIndex))]
                    })]
                };
            }
        }

        return Task.CompletedTask;
    }

    public Task<bool> RemoveAsync(string id, CancellationToken ct = default)
    {
        lock (_gate)
            return Task.FromResult(_store.Remove(id));
    }

    public Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var ids = _store.Values.Where(import => import.UserId == userId).Select(import => import.Id).ToList();
            return Task.FromResult((long)ids.Count(_store.Remove));
        }
    }

    private bool Save(
        LetterboxdBackgroundImport import,
        DateTimeOffset heldLease,
        Func<LetterboxdBackgroundImport, LetterboxdBackgroundImport> next)
    {
        lock (_gate)
        {
            if (!_store.TryGetValue(import.Id, out var stored) || stored.LeaseUntil != heldLease)
                return false;
            _store[import.Id] = next(stored);
            return true;
        }
    }

    private static LetterboxdBackgroundImport WithoutFilms(LetterboxdBackgroundImport import) => import with { Films = [] };
}
