using System.Text;
using CsCheck;
using MoviePicker.Api.Domain.Admin;
using Xunit;

namespace MoviePicker.Api.Tests.Domain.Admin;

public sealed class AdminAuditChainPropertyTests
{
    private static readonly DateTimeOffset Start = new(2026, 12, 1, 0, 0, 0, TimeSpan.Zero);

    private sealed record Journal(List<AdminAuditEntry> Entries, AdminAuditHead Head, DateTimeOffset Now);

    private enum Field
    {
        Seq,
        At,
        Actor,
        Action,
        Target,
        Reason,
        TraceId,
        PreviousAt,
        PreviousHash,
        Hash
    }

    private static readonly Gen<string?> GenOptionalText =
        Gen.Frequency((1, Gen.Const((string?)null)), (3, Gen.String[Gen.Char.AlphaNumeric, 1, 30].Select(text => (string?)text)));

    private static readonly Gen<AdminAuditRecord> GenRecord =
        Gen.Select(Gen.String[Gen.Char['a', 'f'], 24, 24], GenOptionalText, GenOptionalText)
            .Select((actor, target, reason) => new AdminAuditRecord(actor, AdminAction.ConsoleAccessDenied, target, reason));

    private static readonly Gen<Journal> GenJournal =
        Gen.Select(GenRecord, Gen.Int[1, 3_600_000], GenOptionalText).Array[1, 12]
            .Select(steps =>
            {
                var entries = new List<AdminAuditEntry>();
                AdminAuditHead? head = null;
                var at = Start;
                foreach (var (record, gapMilliseconds, traceId) in steps)
                {
                    at = at.AddMilliseconds(gapMilliseconds);
                    var entry = AdminAuditChain.Next(head, record, at, traceId);
                    entries.Add(entry);
                    head = AdminAuditChain.HeadOf(entry);
                }
                return new Journal(entries, head!, at.AddDays(1));
            });

    private static string Changed(string? text) => text is null ? "x" : text + "x";

    private static AdminAuditEntry Tamper(AdminAuditEntry entry, Field field) => field switch
    {
        Field.Seq => entry with { Seq = entry.Seq + 100 },
        Field.At => entry with { At = entry.At.AddMilliseconds(1) },
        Field.Actor => entry with { ActorUserId = Changed(entry.ActorUserId) },
        Field.Action => entry with { Action = Changed(entry.Action) },
        Field.Target => entry with { TargetUserId = Changed(entry.TargetUserId) },
        Field.Reason => entry with { Reason = Changed(entry.Reason) },
        Field.TraceId => entry with { TraceId = Changed(entry.TraceId) },
        Field.PreviousAt => entry with { PreviousAt = (entry.PreviousAt ?? Start).AddMilliseconds(-1) },
        Field.PreviousHash => entry with { PreviousHash = Changed(entry.PreviousHash) },
        _ => entry with { Hash = Changed(entry.Hash) }
    };

    private static List<AdminAuditEntry> InStorageOrder(IEnumerable<AdminAuditEntry> entries) =>
        entries.OrderBy(entry => entry.Seq).ToList();

    [Fact]
    public void Verify_AnUntouchedChain_IsIntact() =>
        GenJournal.Sample(journal =>
            Assert.True(AdminAuditChain.Verify(journal.Entries, journal.Head, journal.Now).IsIntact));

    [Fact]
    public void Verify_AnyFieldOfAnyEntryChanged_IsBroken() =>
        Gen.Select(GenJournal, Gen.Int[0, 1_000], Gen.Enum<Field>()).Sample((journal, pick, field) =>
        {
            var index = pick % journal.Entries.Count;
            var tampered = journal.Entries.ToList();
            tampered[index] = Tamper(tampered[index], field);

            Assert.False(AdminAuditChain.Verify(InStorageOrder(tampered), journal.Head, journal.Now).IsIntact);
        });

    [Fact]
    public void Verify_AnyEntryDeleted_IsBroken() =>
        Gen.Select(GenJournal, Gen.Int[0, 1_000]).Sample((journal, pick) =>
        {
            var remaining = journal.Entries.ToList();
            remaining.RemoveAt(pick % remaining.Count);

            Assert.False(AdminAuditChain.Verify(remaining, journal.Head, journal.Now).IsIntact);
        });

    [Fact]
    public void Verify_OldestEntriesGoneWithTheRetention_StaysIntact() =>
        Gen.Select(GenJournal, Gen.Int[0, 1_000]).Sample((journal, pick) =>
        {
            var expired = pick % journal.Entries.Count;
            var later = journal.Entries[expired].At + AdminAuditChain.Retention;
            var retained = journal.Entries.Skip(expired + 1).ToList();

            Assert.True(AdminAuditChain.Verify(retained, journal.Head, later).IsIntact);
        });

    [Fact]
    public void Next_AnyReason_IsStoredAsOneWellFormedLineWithoutControlCharacters() =>
        Gen.String[Gen.Char, 0, 600].Sample(typed =>
        {
            var reason = AdminAuditChain.Next(null, new AdminAuditRecord("a", AdminAction.ConsoleAccessDenied, Reason: typed), Start, null).Reason;

            if (reason is null)
                return;
            Assert.True(reason.Length <= AdminAuditChain.ReasonMaxLength);
            Assert.DoesNotContain(reason, char.IsControl);
            var strict = new UTF8Encoding(encoderShouldEmitUTF8Identifier: false, throwOnInvalidBytes: true);
            Assert.Equal(reason, strict.GetString(strict.GetBytes(reason)));
        });
}
