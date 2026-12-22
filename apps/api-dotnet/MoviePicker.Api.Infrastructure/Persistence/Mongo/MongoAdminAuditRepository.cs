using System.Runtime.CompilerServices;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoAdminAuditRepository : IAdminAuditRepository
{
    public const string EntriesCollectionName = "admin_audit";
    public const string HeadCollectionName = "admin_audit_head";

    private static readonly ProjectionDefinition<AdminAuditEntryDocument> HashedFields =
        Builders<AdminAuditEntryDocument>.Projection
            .Include(x => x.Seq)
            .Include(x => x.At)
            .Include(x => x.ActorUserId)
            .Include(x => x.Action)
            .Include(x => x.TargetUserId)
            .Include(x => x.Reason)
            .Include(x => x.TraceId)
            .Include(x => x.PreviousAt)
            .Include(x => x.PreviousHash)
            .Include(x => x.Hash);

    private readonly TransactionalCollection<AdminAuditEntryDocument> _entries;
    private readonly TransactionalCollection<AdminAuditHeadDocument> _head;

    public MongoAdminAuditRepository(MongoCollectionFactory collections)
    {
        _entries = collections.GetCollection<AdminAuditEntryDocument>(EntriesCollectionName);
        _head = collections.GetCollection<AdminAuditHeadDocument>(HeadCollectionName);
    }

    public async Task<AdminAuditHead?> GetHeadAsync(CancellationToken ct = default)
    {
        var head = await _head.Find(x => x.Id == AdminAuditHeadDocument.SingletonId).FirstOrDefaultAsync(ct);
        return head is null ? null : new AdminAuditHead(head.LastSeq, head.LastHash, AsUtc(head.LastAt));
    }

    public async Task AppendAsync(AdminAuditEntry entry, CancellationToken ct = default)
    {
        var previousSeq = entry.Seq - 1;
        var update = Builders<AdminAuditHeadDocument>.Update
            .Set(x => x.LastSeq, entry.Seq)
            .Set(x => x.LastHash, entry.Hash)
            .Set(x => x.LastAt, entry.At.UtcDateTime);
        await _head.UpdateOneAsync(
            Builders<AdminAuditHeadDocument>.Filter.Where(x => x.Id == AdminAuditHeadDocument.SingletonId && x.LastSeq == previousSeq),
            update,
            new UpdateOptions { IsUpsert = true },
            ct);
        await _entries.InsertOneAsync(ToDocument(entry), cancellationToken: ct);
    }

    public async Task<IReadOnlyList<AdminAuditEntry>> ListNewestFirstAsync(long? beforeSeq, int limit, CancellationToken ct = default)
    {
        var filter = beforeSeq is { } before
            ? Builders<AdminAuditEntryDocument>.Filter.Lt(x => x.Seq, before)
            : Builders<AdminAuditEntryDocument>.Filter.Empty;
        var documents = await _entries.Find(filter)
            .Sort(Builders<AdminAuditEntryDocument>.Sort.Descending(x => x.Seq))
            .Limit(limit)
            .ToListAsync(ct);
        return documents.Select(ToEntry).ToList();
    }

    public async IAsyncEnumerable<AdminAuditEntry> StreamOldestFirstAsync(
        long upToSeq,
        [EnumeratorCancellation] CancellationToken ct = default)
    {
        using var cursor = await _entries.Find(Builders<AdminAuditEntryDocument>.Filter.Lte(x => x.Seq, upToSeq))
            .Project<AdminAuditEntryDocument>(HashedFields)
            .Sort(Builders<AdminAuditEntryDocument>.Sort.Ascending(x => x.Seq))
            .ToCursorAsync(ct);
        while (await cursor.MoveNextAsync(ct))
        {
            foreach (var document in cursor.Current)
                yield return ToEntry(document);
        }
    }

    private static AdminAuditEntryDocument ToDocument(AdminAuditEntry entry) => new()
    {
        Seq = entry.Seq,
        At = entry.At.UtcDateTime,
        ActorUserId = entry.ActorUserId,
        Action = entry.Action,
        TargetUserId = entry.TargetUserId,
        Reason = entry.Reason,
        TraceId = entry.TraceId,
        PreviousAt = entry.PreviousAt?.UtcDateTime,
        PreviousHash = entry.PreviousHash,
        Hash = entry.Hash
    };

    private static AdminAuditEntry ToEntry(AdminAuditEntryDocument document) => new()
    {
        Seq = document.Seq,
        At = AsUtc(document.At),
        ActorUserId = document.ActorUserId,
        Action = document.Action,
        TargetUserId = document.TargetUserId,
        Reason = document.Reason,
        TraceId = document.TraceId,
        PreviousAt = document.PreviousAt is { } previousAt ? AsUtc(previousAt) : null,
        PreviousHash = document.PreviousHash,
        Hash = document.Hash
    };

    private static DateTimeOffset AsUtc(DateTime value) =>
        new(DateTime.SpecifyKind(value, DateTimeKind.Utc));
}
