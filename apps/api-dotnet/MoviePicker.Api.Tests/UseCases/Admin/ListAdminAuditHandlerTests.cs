using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.Logging;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Admin;

public sealed class ListAdminAuditHandlerTests
{
    private const string Admin = "65f0c0ffee0000000000a001";
    private static readonly DateTimeOffset Now = new(2026, 12, 21, 18, 0, 0, TimeSpan.Zero);

    private readonly InMemoryAdminAuditRepository _audit = new();
    private readonly InMemoryUserRepository _users = new();
    private readonly RecordingUnitOfWork _unitOfWork = new();

    private ListAdminAuditHandler Handler() => new(_audit, _users, new MovableClock(Now));

    private AdminAuditJournal Journal() =>
        new(_audit, _unitOfWork, new MovableClock(Now), new CapturingLogger<AdminAuditJournal>());

    private async Task RecordAsync(int count)
    {
        var journal = Journal();
        for (var index = 0; index < count; index++)
            await journal.RecordAsync(new AdminAuditRecord(Admin, AdminAction.ConsoleAccessDenied, Reason: $"try {index}"), _ => Task.CompletedTask);
    }

    [Fact]
    public async Task HandleAsync_ListsTheNewestEntriesFirst_WithTheSeqOfTheNextPage()
    {
        await RecordAsync(5);

        var page = await Handler().HandleAsync(null, 2);

        Assert.Equal([5L, 4L], page.Items.Select(item => item.Seq));
        Assert.Equal(4, page.NextBefore);
        Assert.Equal("console_access_denied", page.Items[0].Action);
        Assert.Equal("try 4", page.Items[0].Reason);
    }

    [Fact]
    public async Task HandleAsync_TheLastPage_HasNoNextPage()
    {
        await RecordAsync(3);

        var page = await Handler().HandleAsync(2, 20);

        Assert.Equal([1L], page.Items.Select(item => item.Seq));
        Assert.Null(page.NextBefore);
    }

    [Fact]
    public async Task HandleAsync_AnUntouchedJournal_IsReportedIntact()
    {
        await RecordAsync(3);

        var page = await Handler().HandleAsync(null, 20);

        Assert.Equal(AdminAuditPageResponse.IntactChain, page.Chain);
        Assert.Null(page.BrokenAtSeq);
    }

    [Fact]
    public async Task HandleAsync_AnEditedEntry_IsReportedBrokenAtItsSeq()
    {
        await RecordAsync(3);
        var second = (await _audit.ListOldestFirstAsync())[1];
        _audit.Overwrite(second with { Reason = "nothing to see" });

        var page = await Handler().HandleAsync(null, 20);

        Assert.Equal(AdminAuditPageResponse.BrokenChain, page.Chain);
        Assert.Equal(2, page.BrokenAtSeq);
    }

    [Fact]
    public async Task HandleAsync_NamesTheAccountEachEntryIsAbout_AndSaysWhenItIsGone()
    {
        const string goneId = "65f0c0ffee0000000000dead";
        var lea = await _users.AddAsync(new User { Email = "lea@example.test", Handle = "lea_m", DisplayName = "Léa" });
        await RecordAsync(1);
        await Journal().RecordAsync(new AdminAuditRecord(Admin, AdminAction.AdminAccountSuspended, lea.Id), _ => Task.CompletedTask);
        await Journal().RecordAsync(new AdminAuditRecord(Admin, AdminAction.AdminPhotoDismissed, goneId), _ => Task.CompletedTask);

        var page = await Handler().HandleAsync(null, 20);

        Assert.Equal(
            [(goneId, null, true), (lea.Id, "lea_m", false), (null, null, false)],
            page.Items.Select(item => (item.TargetUserId, item.TargetHandle, item.IsTargetDeleted)));
    }

    private sealed class AppendingRightAfterTheHead(InMemoryAdminAuditRepository inner, Func<Task> append) : IAdminAuditRepository
    {
        public async Task<AdminAuditHead?> GetHeadAsync(CancellationToken ct = default)
        {
            var head = await inner.GetHeadAsync(ct);
            await append();
            return head;
        }

        public Task AppendAsync(AdminAuditEntry entry, CancellationToken ct = default) => inner.AppendAsync(entry, ct);

        public Task<IReadOnlyList<AdminAuditEntry>> ListNewestFirstAsync(long? beforeSeq, int limit, CancellationToken ct = default) =>
            inner.ListNewestFirstAsync(beforeSeq, limit, ct);

        public IAsyncEnumerable<AdminAuditEntry> StreamOldestFirstAsync(long upToSeq, CancellationToken ct = default) =>
            inner.StreamOldestFirstAsync(upToSeq, ct);
    }

    [Fact]
    public async Task HandleAsync_AnEntryAppendedOnceTheHeadIsRead_DoesNotBreakTheChain()
    {
        await RecordAsync(2);
        var racing = new AppendingRightAfterTheHead(_audit, () => RecordAsync(1));

        var page = await new ListAdminAuditHandler(racing, _users, new MovableClock(Now)).HandleAsync(null, 20);

        Assert.Equal(AdminAuditPageResponse.IntactChain, page.Chain);
    }

    [Fact]
    public async Task HandleAsync_TheFirstEntryAppendedOnceTheEmptyHeadIsRead_DoesNotBreakTheChain()
    {
        var racing = new AppendingRightAfterTheHead(_audit, () => RecordAsync(1));

        var page = await new ListAdminAuditHandler(racing, _users, new MovableClock(Now)).HandleAsync(null, 20);

        Assert.Equal(AdminAuditPageResponse.IntactChain, page.Chain);
        Assert.Null(page.BrokenAtSeq);
    }

    [Fact]
    public async Task HandleAsync_AnEntryThisRevisionDoesNotKnow_IsListedAsStoredAndVerifies()
    {
        await RecordAsync(1);
        var head = await _audit.GetHeadAsync();
        var future = AdminAuditChain.Next(head, new AdminAuditRecord(Admin, AdminAction.ConsoleAccessDenied), Now, null) with
        {
            Action = "account_suspended"
        };
        await _audit.AppendAsync(future with { Hash = AdminAuditChain.HashOf(future) });

        var page = await Handler().HandleAsync(null, 20);

        Assert.Equal("account_suspended", page.Items[0].Action);
        Assert.Equal(AdminAuditPageResponse.IntactChain, page.Chain);
    }
}
