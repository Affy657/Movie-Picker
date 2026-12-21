using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace MoviePicker.Api.Domain.Admin;

public static class AdminAuditChain
{
    public const int ReasonMaxLength = 500;

    private const string CanonicalVersion = "admin-audit-v1;";
    private const string NullField = "~;";

    public static readonly string GenesisHash = new('0', 64);

    public static readonly TimeSpan Retention = TimeSpan.FromDays(400);

    private static readonly TimeSpan ExpiryClockTolerance = TimeSpan.FromHours(1);

    public static AdminAuditEntry Next(AdminAuditHead? head, AdminAuditRecord record, DateTimeOffset at, string? traceId)
    {
        var entry = new AdminAuditEntry
        {
            Seq = (head?.LastSeq ?? 0) + 1,
            At = ToMilliseconds(at),
            ActorUserId = record.ActorUserId,
            Action = record.Action,
            TargetUserId = record.TargetUserId,
            Reason = CleanReason(record.Reason),
            TraceId = traceId,
            PreviousAt = head?.LastAt,
            PreviousHash = head?.LastHash ?? GenesisHash
        };
        return entry with { Hash = HashOf(entry) };
    }

    public static AdminAuditHead HeadOf(AdminAuditEntry entry) => new(entry.Seq, entry.Hash, entry.At);

    public static string HashOf(AdminAuditEntry entry)
    {
        var canonical = string.Concat(
            CanonicalVersion,
            Field(entry.Seq.ToString(CultureInfo.InvariantCulture)),
            Field(Milliseconds(entry.At)),
            Field(entry.ActorUserId),
            Field(AdminActionNames.Of(entry.Action)),
            Field(entry.TargetUserId),
            Field(entry.Reason),
            Field(entry.TraceId),
            Field(entry.PreviousAt is { } previousAt ? Milliseconds(previousAt) : null),
            Field(entry.PreviousHash));
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(canonical)));
    }

    public static AdminAuditVerification Verify(
        IReadOnlyList<AdminAuditEntry> oldestFirst,
        AdminAuditHead? head,
        DateTimeOffset now)
    {
        var brokenAt = FirstBrokenLink(oldestFirst, now) ?? HeadMismatch(oldestFirst, head, now);
        return brokenAt is null ? AdminAuditVerification.Intact : new AdminAuditVerification(brokenAt);
    }

    private static long? FirstBrokenLink(IReadOnlyList<AdminAuditEntry> entries, DateTimeOffset now)
    {
        for (var index = 0; index < entries.Count; index++)
        {
            var entry = entries[index];
            if (!string.Equals(HashOf(entry), entry.Hash, StringComparison.Ordinal))
                return entry.Seq;
            var brokenAt = index == 0 ? MissingBeforeOldest(entry, now) : MissingBetween(entries[index - 1], entry);
            if (brokenAt is not null)
                return brokenAt;
        }
        return null;
    }

    private static long? MissingBeforeOldest(AdminAuditEntry oldest, DateTimeOffset now) =>
        oldest.PreviousAt is { } previousAt && !HasExpired(previousAt, now) ? oldest.Seq - 1 : null;

    private static long? MissingBetween(AdminAuditEntry previous, AdminAuditEntry entry)
    {
        if (entry.Seq != previous.Seq + 1)
            return previous.Seq + 1;
        var linked = string.Equals(entry.PreviousHash, previous.Hash, StringComparison.Ordinal)
            && entry.PreviousAt == previous.At;
        return linked ? null : entry.Seq;
    }

    private static long? HeadMismatch(IReadOnlyList<AdminAuditEntry> entries, AdminAuditHead? head, DateTimeOffset now)
    {
        if (entries.Count == 0)
            return head is null || HasExpired(head.LastAt, now) ? null : head.LastSeq;

        var last = entries[^1];
        if (head is null)
            return last.Seq;
        if (head.LastSeq != last.Seq)
            return Math.Min(head.LastSeq, last.Seq) + 1;
        var matches = string.Equals(head.LastHash, last.Hash, StringComparison.Ordinal) && head.LastAt == last.At;
        return matches ? null : last.Seq;
    }

    private static bool HasExpired(DateTimeOffset at, DateTimeOffset now) =>
        now - at >= Retention - ExpiryClockTolerance;

    private static string? CleanReason(string? reason)
    {
        var cleaned = UserText.Clean(reason);
        if (cleaned.Length > ReasonMaxLength)
        {
            var cut = char.IsHighSurrogate(cleaned[ReasonMaxLength - 1]) ? ReasonMaxLength - 1 : ReasonMaxLength;
            cleaned = cleaned[..cut].TrimEnd();
        }
        return cleaned.Length == 0 ? null : cleaned;
    }

    private static DateTimeOffset ToMilliseconds(DateTimeOffset at) =>
        DateTimeOffset.FromUnixTimeMilliseconds(at.ToUnixTimeMilliseconds());

    private static string Milliseconds(DateTimeOffset at) =>
        at.ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture);

    private static string Field(string? value) =>
        value is null ? NullField : string.Concat(value.Length.ToString(CultureInfo.InvariantCulture), ":", value, ";");
}
