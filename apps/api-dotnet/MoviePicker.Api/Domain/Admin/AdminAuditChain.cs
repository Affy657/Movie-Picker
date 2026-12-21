using System.Globalization;
using System.Security.Cryptography;
using System.Text;

namespace MoviePicker.Api.Domain.Admin;

public static class AdminAuditChain
{
    public const int ReasonMaxLength = 500;

    private const string CanonicalVersion = "admin-audit-v1;";
    private const string NullField = "~;";
    private const char ReplacementCharacter = '\uFFFD';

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
            Action = AdminActionNames.Of(record.Action),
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
            Field(entry.Action),
            Field(entry.TargetUserId),
            Field(entry.Reason),
            Field(entry.TraceId),
            Field(entry.PreviousAt is { } previousAt ? Milliseconds(previousAt) : null),
            Field(entry.PreviousHash));
        return Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(canonical)));
    }

    public static AdminAuditVerification Verify(
        IEnumerable<AdminAuditEntry> oldestFirst,
        AdminAuditHead? head,
        DateTimeOffset now)
    {
        var verifier = new AdminAuditChainVerifier(now);
        foreach (var entry in oldestFirst)
            verifier.Add(entry);
        return verifier.Complete(head);
    }

    internal static bool HasExpired(DateTimeOffset at, DateTimeOffset now) =>
        now - at >= Retention - ExpiryClockTolerance;

    private static string? CleanReason(string? reason)
    {
        var cleaned = WellFormed(UserText.Clean(reason));
        if (cleaned.Length > ReasonMaxLength)
        {
            var cut = char.IsHighSurrogate(cleaned[ReasonMaxLength - 1]) ? ReasonMaxLength - 1 : ReasonMaxLength;
            cleaned = cleaned[..cut].TrimEnd();
        }
        return cleaned.Length == 0 ? null : cleaned;
    }

    private static string WellFormed(string text)
    {
        var characters = text.ToCharArray();
        var index = 0;
        while (index < characters.Length)
        {
            if (char.IsSurrogatePair(text, index))
            {
                index += 2;
                continue;
            }
            if (char.IsSurrogate(characters[index]))
                characters[index] = ReplacementCharacter;
            index++;
        }
        return new string(characters);
    }

    private static DateTimeOffset ToMilliseconds(DateTimeOffset at) =>
        DateTimeOffset.FromUnixTimeMilliseconds(at.ToUnixTimeMilliseconds());

    private static string Milliseconds(DateTimeOffset at) =>
        at.ToUnixTimeMilliseconds().ToString(CultureInfo.InvariantCulture);

    private static string Field(string? value) =>
        value is null ? NullField : string.Concat(value.Length.ToString(CultureInfo.InvariantCulture), ":", value, ";");
}
