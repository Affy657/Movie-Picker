using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence;

public abstract class AdminAuditRepositoryContract
{
    private const string AdminId = "65f0c0ffee0000000000a001";
    private const string TargetId = "65f0c0ffee0000000000b002";

    private static readonly DateTimeOffset FirstAt = new(2026, 12, 21, 18, 0, 0, 123, TimeSpan.Zero);

    protected abstract IAdminAuditRepository Journal { get; }

    private async Task<IReadOnlyList<AdminAuditEntry>> AppendAsync(int count)
    {
        var appended = new List<AdminAuditEntry>();
        for (var i = 0; i < count; i++)
        {
            var head = await Journal.GetHeadAsync();
            var at = (head?.LastAt ?? FirstAt).AddMinutes(1);
            var record = new AdminAuditRecord(AdminId, AdminAction.ConsoleAccessDenied, i % 2 == 0 ? TargetId : null, i % 2 == 0 ? "email" : null);
            var entry = AdminAuditChain.Next(head, record, at, i % 2 == 0 ? "4bf92f3577b34da6a3ce929d0e0e4736" : null);
            await Journal.AppendAsync(entry);
            appended.Add(entry);
        }
        return appended;
    }

    [Fact]
    public async Task AppendAsync_KeepsEveryFieldTheHashCovers_AndMovesTheHead()
    {
        var appended = await AppendAsync(2);

        var stored = await Journal.ListNewestFirstAsync(beforeSeq: null, limit: 2);
        var head = await Journal.GetHeadAsync();

        Assert.Equal(appended.Reverse(), stored);
        Assert.Equal(AdminAuditChain.HeadOf(appended[^1]), head);
        Assert.All(stored, entry => Assert.Equal(AdminAuditChain.HashOf(entry), entry.Hash));
    }

    [Fact]
    public async Task ListNewestFirstAsync_PagesBackwardsFromASeq()
    {
        var appended = await AppendAsync(5);

        var page = await Journal.ListNewestFirstAsync(beforeSeq: appended[3].Seq, limit: 2);

        Assert.Equal([appended[2].Seq, appended[1].Seq], page.Select(entry => entry.Seq));
    }

    [Fact]
    public async Task StreamOldestFirstAsync_ReturnsTheChainInOrderUpToASeq_WhichVerifies()
    {
        var before = (await Journal.GetHeadAsync())?.LastSeq ?? 0;
        var appended = await AppendAsync(3);

        var all = await Journal.StreamOldestFirstAsync(long.MaxValue).ToListAsync();
        var upToTheSecond = await Journal.StreamOldestFirstAsync(appended[1].Seq).ToListAsync();
        var verification = AdminAuditChain.Verify(all, await Journal.GetHeadAsync(), all[^1].At);

        Assert.Equal(appended, all.Where(entry => entry.Seq > before));
        Assert.Equal(appended.Take(2), upToTheSecond.Where(entry => entry.Seq > before));
        Assert.Equal(all.Select(entry => entry.Seq).Order(), all.Select(entry => entry.Seq));
        Assert.True(verification.IsIntact);
    }

    [Fact]
    public async Task AnActionThisRevisionDoesNotKnow_IsReadBackAsStored()
    {
        var head = await Journal.GetHeadAsync();
        var at = (head?.LastAt ?? FirstAt).AddMinutes(1);
        var future = AdminAuditChain.Next(head, new AdminAuditRecord(AdminId, AdminAction.ConsoleAccessDenied), at, null) with
        {
            Action = "account_suspended"
        };
        future = future with { Hash = AdminAuditChain.HashOf(future) };
        await Journal.AppendAsync(future);

        var stored = await Journal.StreamOldestFirstAsync(long.MaxValue).ToListAsync();

        Assert.Equal(future, stored[^1]);
        Assert.True(AdminAuditChain.Verify(stored, await Journal.GetHeadAsync(), at).IsIntact);
    }

    [Fact]
    public async Task AppendAsync_AnEntryThatDoesNotFollowTheHead_IsRefused()
    {
        var appended = await AppendAsync(1);
        var stale = AdminAuditChain.Next(null, new AdminAuditRecord(AdminId, AdminAction.ConsoleAccessDenied), FirstAt, null);

        await Assert.ThrowsAnyAsync<Exception>(() => Journal.AppendAsync(stale with { Seq = appended[0].Seq }));

        Assert.Equal(AdminAuditChain.HeadOf(appended[0]), await Journal.GetHeadAsync());
    }
}
