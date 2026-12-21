using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Admin;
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
    private readonly RecordingUnitOfWork _unitOfWork = new();

    private ListAdminAuditHandler Handler() => new(_audit, _unitOfWork, new MovableClock(Now));

    private async Task RecordAsync(int count)
    {
        var journal = new AdminAuditJournal(_audit, _unitOfWork, new MovableClock(Now), new CapturingLogger<AdminAuditJournal>());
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
    public async Task HandleAsync_ReadsTheJournalAndItsHeadInOneSnapshot()
    {
        await RecordAsync(1);
        var executionsBefore = _unitOfWork.Executions;

        await Handler().HandleAsync(null, 20);

        Assert.Equal(executionsBefore + 1, _unitOfWork.Executions);
    }
}
