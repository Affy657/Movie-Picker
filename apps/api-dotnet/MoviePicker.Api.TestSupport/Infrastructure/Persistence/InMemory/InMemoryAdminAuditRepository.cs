using System.Runtime.CompilerServices;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryAdminAuditRepository : IAdminAuditRepository
{
    private readonly object _gate = new();
    private readonly SortedDictionary<long, AdminAuditEntry> _entries = [];
    private AdminAuditHead? _head;

    public Task<AdminAuditHead?> GetHeadAsync(CancellationToken ct = default)
    {
        lock (_gate)
            return Task.FromResult(_head);
    }

    public Task AppendAsync(AdminAuditEntry entry, CancellationToken ct = default)
    {
        lock (_gate)
        {
            if (entry.Seq != (_head?.LastSeq ?? 0) + 1 || !_entries.TryAdd(entry.Seq, entry))
                throw new InvalidOperationException($"Entry {entry.Seq} does not follow the head of the journal");
            _head = AdminAuditChain.HeadOf(entry);
        }
        return Task.CompletedTask;
    }

    public Task<IReadOnlyList<AdminAuditEntry>> ListNewestFirstAsync(long? beforeSeq, int limit, CancellationToken ct = default)
    {
        lock (_gate)
        {
            IReadOnlyList<AdminAuditEntry> page = _entries.Values
                .Where(entry => beforeSeq is null || entry.Seq < beforeSeq)
                .Reverse()
                .Take(limit)
                .ToList();
            return Task.FromResult(page);
        }
    }

    public async IAsyncEnumerable<AdminAuditEntry> StreamOldestFirstAsync(
        long upToSeq,
        [EnumeratorCancellation] CancellationToken ct = default)
    {
        List<AdminAuditEntry> snapshot;
        lock (_gate)
            snapshot = _entries.Values.Where(entry => entry.Seq <= upToSeq).ToList();
        foreach (var entry in snapshot)
        {
            ct.ThrowIfCancellationRequested();
            yield return entry;
        }
        await Task.CompletedTask;
    }

    public Task<IReadOnlyList<AdminAuditEntry>> ListOldestFirstAsync()
    {
        lock (_gate)
        {
            IReadOnlyList<AdminAuditEntry> all = _entries.Values.ToList();
            return Task.FromResult(all);
        }
    }

    public void Overwrite(AdminAuditEntry entry)
    {
        lock (_gate)
            _entries[entry.Seq] = entry;
    }

    public void Delete(long seq)
    {
        lock (_gate)
            _entries.Remove(seq);
    }
}
