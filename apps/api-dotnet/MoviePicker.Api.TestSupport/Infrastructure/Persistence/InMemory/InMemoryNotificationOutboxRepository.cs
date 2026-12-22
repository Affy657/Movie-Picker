using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryNotificationOutboxRepository : INotificationOutboxRepository
{
    private readonly Dictionary<string, QueuedNotification> _store = new(StringComparer.Ordinal);
    private readonly Lock _gate = new();

    public IReadOnlyList<QueuedNotification> Pending()
    {
        lock (_gate)
            return [.. _store.Values];
    }

    public Task<QueuedNotification> AddAsync(QueuedNotification notification, CancellationToken ct = default)
    {
        var added = notification with { Id = Guid.NewGuid().ToString("N")[..24] };
        lock (_gate)
            _store[added.Id] = added;
        return Task.FromResult(added);
    }

    public Task<QueuedNotification?> GetAsync(string id, CancellationToken ct = default)
    {
        lock (_gate)
            return Task.FromResult(_store.GetValueOrDefault(id));
    }

    public Task<QueuedNotification?> ClaimNextDueAsync(DateTimeOffset now, TimeSpan lease, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var due = _store.Values
                .Where(entry => !entry.HasFailed && entry.AvailableAt <= now)
                .OrderBy(entry => entry.AvailableAt)
                .FirstOrDefault();
            if (due is null)
                return Task.FromResult<QueuedNotification?>(null);

            var claimed = due with { AvailableAt = now + lease, Attempts = due.Attempts + 1 };
            _store[claimed.Id] = claimed;
            return Task.FromResult<QueuedNotification?>(claimed);
        }
    }

    public Task PostponeAsync(string id, DateTimeOffset availableAt, string? lastError = null, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_store.TryGetValue(id, out var entry))
                _store[id] = entry with { AvailableAt = availableAt, LastError = lastError ?? entry.LastError };
        }
        return Task.CompletedTask;
    }

    public Task RecordLastErrorAsync(string id, string lastError, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_store.TryGetValue(id, out var entry) && !entry.HasFailed)
                _store[id] = entry with { LastError = lastError };
        }
        return Task.CompletedTask;
    }

    public Task MarkFailedAsync(string id, DateTimeOffset failedAt, int attempts, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_store.TryGetValue(id, out var entry))
                _store[id] = entry with { FailedAt = failedAt, Attempts = attempts, AvailableAt = QueuedNotification.NeverDue };
        }
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<QueuedNotification>> ListFailedAsync(int limit, CancellationToken ct = default)
    {
        lock (_gate)
        {
            IReadOnlyList<QueuedNotification> failed = _store.Values
                .Where(entry => entry.HasFailed)
                .OrderByDescending(entry => entry.FailedAt)
                .Take(limit)
                .ToList();
            return Task.FromResult(failed);
        }
    }

    public Task<QueuedNotification?> RequeueFailedAsync(
        string id,
        DateTimeOffset queuedAt,
        DateTimeOffset availableAt,
        CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (!_store.TryGetValue(id, out var entry) || !entry.HasFailed)
                return Task.FromResult<QueuedNotification?>(null);

            var requeued = entry with { FailedAt = null, LastError = null, Attempts = 0, CreatedAt = queuedAt, AvailableAt = availableAt };
            _store[id] = requeued;
            return Task.FromResult<QueuedNotification?>(requeued);
        }
    }

    public Task<bool> DeleteFailedAsync(string id, CancellationToken ct = default)
    {
        lock (_gate)
            return Task.FromResult(_store.TryGetValue(id, out var entry) && entry.HasFailed && _store.Remove(id));
    }

    public Task MarkDeliveredAsync(string id, IReadOnlyCollection<string> userIds, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (_store.TryGetValue(id, out var entry))
                _store[id] = entry with { DeliveredUserIds = [.. entry.DeliveredUserIds.Union(userIds, StringComparer.Ordinal)] };
        }
        return Task.CompletedTask;
    }

    public Task DeleteAsync(string id, CancellationToken ct = default)
    {
        lock (_gate)
            _store.Remove(id);
        return Task.CompletedTask;
    }

    public Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default)
    {
        lock (_gate)
        {
            var ids = _store.Values.Where(entry => entry.EventId == eventId).Select(entry => entry.Id).ToList();
            foreach (var id in ids)
                _store.Remove(id);
            return Task.FromResult((long)ids.Count);
        }
    }
}
