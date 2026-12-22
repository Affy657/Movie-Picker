using MoviePicker.Api.Domain.Admin;
using Xunit;

namespace MoviePicker.Api.Tests.Domain.Admin;

public sealed class AdminAuditChainTests
{
    private const string Admin = "65f0c0ffee0000000000a001";
    private static readonly DateTimeOffset Start = new(2026, 12, 21, 18, 0, 0, TimeSpan.Zero);

    private static AdminAuditRecord Denial(string method = "email") =>
        new(Admin, AdminAction.ConsoleAccessDenied, Reason: method);

    private static List<AdminAuditEntry> ChainOf(int count)
    {
        var entries = new List<AdminAuditEntry>();
        AdminAuditHead? head = null;
        for (var index = 0; index < count; index++)
        {
            var entry = AdminAuditChain.Next(head, Denial(), Start.AddMinutes(index), $"trace{index}");
            entries.Add(entry);
            head = AdminAuditChain.HeadOf(entry);
        }
        return entries;
    }

    [Fact]
    public void Next_WithoutHead_StartsAtOneFromTheGenesisHash()
    {
        var entry = AdminAuditChain.Next(null, Denial(), Start, "4bf92f3577b34da6a3ce929d0e0e4736");

        Assert.Equal(1, entry.Seq);
        Assert.Equal(AdminAuditChain.GenesisHash, entry.PreviousHash);
        Assert.Null(entry.PreviousAt);
        Assert.Equal(64, entry.Hash.Length);
        Assert.Equal(AdminAuditChain.HashOf(entry), entry.Hash);
    }

    [Fact]
    public void Next_AfterAHead_LinksToIt()
    {
        var first = AdminAuditChain.Next(null, Denial(), Start, null);

        var second = AdminAuditChain.Next(AdminAuditChain.HeadOf(first), Denial(), Start.AddSeconds(5), null);

        Assert.Equal(2, second.Seq);
        Assert.Equal(first.Hash, second.PreviousHash);
        Assert.Equal(first.At, second.PreviousAt);
        Assert.NotEqual(first.Hash, second.Hash);
    }

    [Fact]
    public void Next_KeepsTheTimeToTheMillisecondTheDatabaseStores()
    {
        var entry = AdminAuditChain.Next(null, Denial(), Start.AddTicks(12_345), null);

        Assert.Equal(Start.AddMilliseconds(1), entry.At);
    }

    [Fact]
    public void Next_CleansTheReasonToOneCappedLine()
    {
        var typed = "  first line\nsecond\u202E line " + new string('x', AdminAuditChain.ReasonMaxLength);

        var entry = AdminAuditChain.Next(null, Denial(typed), Start, null);

        Assert.StartsWith("first line second line x", entry.Reason);
        Assert.Equal(AdminAuditChain.ReasonMaxLength, entry.Reason!.Length);
        Assert.Null(AdminAuditChain.Next(null, Denial(" \n "), Start, null).Reason);
    }

    [Fact]
    public void Next_DoesNotCutASurrogatePairInHalf()
    {
        var typed = new string('x', AdminAuditChain.ReasonMaxLength - 1) + "🍿";

        var entry = AdminAuditChain.Next(null, Denial(typed), Start, null);

        Assert.Equal(new string('x', AdminAuditChain.ReasonMaxLength - 1), entry.Reason);
    }

    [Fact]
    public void HashOf_TellsANullFieldFromAnEmptyOne()
    {
        var entry = AdminAuditChain.Next(null, Denial(), Start, null);

        Assert.NotEqual(AdminAuditChain.HashOf(entry), AdminAuditChain.HashOf(entry with { TraceId = string.Empty }));
    }

    [Fact]
    public void Verify_AnUntouchedChainWithItsHead_IsIntact()
    {
        var entries = ChainOf(3);

        var verification = AdminAuditChain.Verify(entries, AdminAuditChain.HeadOf(entries[^1]), Start.AddDays(1));

        Assert.True(verification.IsIntact);
        Assert.Null(verification.BrokenAtSeq);
    }

    [Fact]
    public void Verify_AnEmptyJournalWithoutHead_IsIntact()
    {
        Assert.True(AdminAuditChain.Verify([], null, Start).IsIntact);
    }

    [Fact]
    public void Verify_AnEditedEntry_IsBrokenAtThatEntry()
    {
        var entries = ChainOf(3);
        var head = AdminAuditChain.HeadOf(entries[^1]);
        entries[1] = entries[1] with { Reason = "nothing happened" };

        Assert.Equal(2, AdminAuditChain.Verify(entries, head, Start.AddDays(1)).BrokenAtSeq);
    }

    [Fact]
    public void Verify_AMissingEntryInTheMiddle_IsBrokenAtTheMissingSeq()
    {
        var entries = ChainOf(4);
        var head = AdminAuditChain.HeadOf(entries[^1]);
        entries.RemoveAt(2);

        Assert.Equal(3, AdminAuditChain.Verify(entries, head, Start.AddDays(1)).BrokenAtSeq);
    }

    [Fact]
    public void Verify_AMissingLastEntry_IsCaughtByTheHead()
    {
        var entries = ChainOf(3);
        var head = AdminAuditChain.HeadOf(entries[^1]);
        entries.RemoveAt(2);

        Assert.Equal(3, AdminAuditChain.Verify(entries, head, Start.AddDays(1)).BrokenAtSeq);
    }

    [Fact]
    public void Verify_AHeadThatNoLongerMatchesTheLastEntry_IsBroken()
    {
        var entries = ChainOf(2);

        Assert.Equal(2, AdminAuditChain.Verify(entries, null, Start.AddDays(1)).BrokenAtSeq);
        Assert.Equal(2, AdminAuditChain.Verify(entries, AdminAuditChain.HeadOf(entries[1]) with { LastHash = entries[0].Hash }, Start.AddDays(1)).BrokenAtSeq);
        Assert.Equal(2, AdminAuditChain.Verify(entries, AdminAuditChain.HeadOf(entries[0]), Start.AddDays(1)).BrokenAtSeq);
    }

    [Fact]
    public void Verify_AMissingOldestEntryStillWithinTheRetention_IsBroken()
    {
        var entries = ChainOf(3);
        var head = AdminAuditChain.HeadOf(entries[^1]);
        entries.RemoveAt(0);

        Assert.Equal(1, AdminAuditChain.Verify(entries, head, Start.AddDays(1)).BrokenAtSeq);
    }

    [Fact]
    public void Verify_OldestEntriesGoneWithTheRetention_IsIntact()
    {
        var entries = ChainOf(3);
        var head = AdminAuditChain.HeadOf(entries[^1]);
        entries.RemoveAt(0);

        var afterRetention = entries[0].PreviousAt!.Value + AdminAuditChain.Retention;

        Assert.True(AdminAuditChain.Verify(entries, head, afterRetention).IsIntact);
    }

    [Fact]
    public void Verify_EveryEntryGone_IsIntactOnlyOnceTheHeadIsPastTheRetention()
    {
        var entries = ChainOf(2);
        var head = AdminAuditChain.HeadOf(entries[^1]);

        Assert.Equal(2, AdminAuditChain.Verify([], head, Start.AddDays(1)).BrokenAtSeq);
        Assert.True(AdminAuditChain.Verify([], head, head.LastAt + AdminAuditChain.Retention).IsIntact);
    }

    [Fact]
    public void ActionNames_AreStableAndOnePerAction()
    {
        var names = Enum.GetValues<AdminAction>().Select(AdminActionNames.Of).ToList();

        Assert.Equal(
            [
                "console_access_denied",
                "admin_passkey_added",
                "admin_passkey_removed",
                "admin_password_reset",
                "admin_photo_removed",
                "admin_photo_dismissed",
                "admin_account_suspended",
                "admin_account_reactivated",
                "admin_notification_resent",
                "admin_notification_dismissed"
            ],
            names);
        Assert.Equal(names.Count, names.Distinct(StringComparer.Ordinal).Count());
    }

    [Fact]
    public void HashOf_KeepsTheCanonicalFormOfTheFirstRevision()
    {
        var entry = new AdminAuditEntry
        {
            Seq = 1,
            At = new DateTimeOffset(2026, 12, 21, 18, 42, 0, TimeSpan.Zero),
            ActorUserId = Admin,
            Action = "console_access_denied",
            Reason = "email",
            PreviousHash = AdminAuditChain.GenesisHash
        };

        Assert.Equal("33ac9d9231c4d652e45269488cb3a3c257aa125ec9926cc7fa930d9e409f49c5", AdminAuditChain.HashOf(entry));
    }

    [Fact]
    public void Verify_AnActionThisRevisionDoesNotKnow_StillVerifies()
    {
        var unknown = new AdminAuditEntry
        {
            Seq = 1,
            At = Start,
            ActorUserId = Admin,
            Action = "account_suspended",
            TargetUserId = "65f0c0ffee0000000000b002",
            PreviousHash = AdminAuditChain.GenesisHash
        };
        unknown = unknown with { Hash = AdminAuditChain.HashOf(unknown) };
        var next = AdminAuditChain.Next(AdminAuditChain.HeadOf(unknown), Denial(), Start.AddMinutes(1), null);

        Assert.True(AdminAuditChain.Verify([unknown, next], AdminAuditChain.HeadOf(next), Start.AddDays(1)).IsIntact);
    }

    [Fact]
    public void Next_ReplacesAHalfSurrogateThatUtf8CannotStore()
    {
        var entry = AdminAuditChain.Next(null, Denial("a\uD83Cb\uDF7F"), Start, null);

        Assert.Equal("a\uFFFDb\uFFFD", entry.Reason);
    }
}
