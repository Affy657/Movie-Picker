namespace MoviePicker.Api.Domain.Admin;

public sealed class AdminAuditChainVerifier
{
    private readonly DateTimeOffset _now;
    private AdminAuditEntry? _last;
    private long? _brokenAt;

    public AdminAuditChainVerifier(DateTimeOffset now) => _now = now;

    public void Add(AdminAuditEntry entry)
    {
        if (_brokenAt is not null)
            return;
        if (!string.Equals(AdminAuditChain.HashOf(entry), entry.Hash, StringComparison.Ordinal))
            _brokenAt = entry.Seq;
        else
            _brokenAt = _last is null ? MissingBeforeOldest(entry) : MissingBetween(_last, entry);
        _last = entry;
    }

    public AdminAuditVerification Complete(AdminAuditHead? head)
    {
        var brokenAt = _brokenAt ?? HeadMismatch(head);
        return brokenAt is null ? AdminAuditVerification.Intact : new AdminAuditVerification(brokenAt);
    }

    private long? MissingBeforeOldest(AdminAuditEntry oldest) =>
        oldest.PreviousAt is { } previousAt && !AdminAuditChain.HasExpired(previousAt, _now) ? oldest.Seq - 1 : null;

    private static long? MissingBetween(AdminAuditEntry previous, AdminAuditEntry entry)
    {
        if (entry.Seq != previous.Seq + 1)
            return previous.Seq + 1;
        var linked = string.Equals(entry.PreviousHash, previous.Hash, StringComparison.Ordinal)
            && entry.PreviousAt == previous.At;
        return linked ? null : entry.Seq;
    }

    private long? HeadMismatch(AdminAuditHead? head)
    {
        if (_last is null)
            return head is null || AdminAuditChain.HasExpired(head.LastAt, _now) ? null : head.LastSeq;

        if (head is null)
            return _last.Seq;
        if (head.LastSeq != _last.Seq)
            return Math.Min(head.LastSeq, _last.Seq) + 1;
        var matches = string.Equals(head.LastHash, _last.Hash, StringComparison.Ordinal) && head.LastAt == _last.At;
        return matches ? null : _last.Seq;
    }
}
