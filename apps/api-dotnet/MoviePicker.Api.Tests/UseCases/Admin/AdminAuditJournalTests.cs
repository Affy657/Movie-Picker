using System.Diagnostics;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.Logging;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Admin;

public sealed class AdminAuditJournalTests
{
    private const string Admin = "65f0c0ffee0000000000a001";
    private static readonly DateTimeOffset Now = new(2026, 12, 21, 18, 42, 0, TimeSpan.Zero);

    private readonly InMemoryAdminAuditRepository _audit = new();
    private readonly RecordingUnitOfWork _unitOfWork = new();
    private readonly CapturingLogger<AdminAuditJournal> _logger = new();

    private AdminAuditJournal Journal() => new(_audit, _unitOfWork, new MovableClock(Now), _logger);

    private static AdminAuditRecord Denial() => new(Admin, AdminAction.ConsoleAccessDenied, Reason: "email");

    [Fact]
    public async Task RecordAsync_RunsTheActionAndAppendsTheEntryInTheSameUnitOfWork()
    {
        var actionRanInside = false;

        var entry = await Journal().RecordAsync(Denial(), _ =>
        {
            actionRanInside = _unitOfWork.IsExecuting;
            return Task.CompletedTask;
        });

        Assert.True(actionRanInside);
        Assert.Equal(1, _unitOfWork.Executions);
        Assert.Equal(1, entry.Seq);
        Assert.Equal(Now, entry.At);
        Assert.Equal(Admin, entry.ActorUserId);
        Assert.Equal(entry, Assert.Single(await _audit.ListOldestFirstAsync()));
        Assert.Equal(AdminAuditChain.HeadOf(entry), await _audit.GetHeadAsync());
    }

    [Fact]
    public async Task RecordAsync_ChainsEachEntryOnThePreviousOne()
    {
        var first = await Journal().RecordAsync(Denial(), _ => Task.CompletedTask);

        var second = await Journal().RecordAsync(Denial(), _ => Task.CompletedTask);

        Assert.Equal(2, second.Seq);
        Assert.Equal(first.Hash, second.PreviousHash);
        Assert.True(AdminAuditChain.Verify(await _audit.ListOldestFirstAsync(), await _audit.GetHeadAsync(), Now).IsIntact);
    }

    [Fact]
    public async Task RecordAsync_AnchorsTheHashInTheLogOnceCommitted()
    {
        var entry = await Journal().RecordAsync(Denial(), _ => Task.CompletedTask);

        var line = Assert.Single(_logger.Entries).Message;
        Assert.StartsWith("AdminAudit ", line);
        Assert.Contains("seq=1", line);
        Assert.Contains("action=console_access_denied", line);
        Assert.Contains($"hash={entry.Hash}", line);
    }

    [Fact]
    public async Task RecordAsync_WhenTheActionFails_RecordsNothing()
    {
        await Assert.ThrowsAsync<InvalidOperationException>(() =>
            Journal().RecordAsync(Denial(), _ => throw new InvalidOperationException("refused")));

        Assert.Empty(await _audit.ListOldestFirstAsync());
        Assert.Empty(_logger.Entries);
    }

    [Fact]
    public async Task RecordAsync_KeepsTheTraceOfTheRequest()
    {
        using var activity = new Activity("admin-request").SetIdFormat(ActivityIdFormat.W3C).Start();

        var entry = await Journal().RecordAsync(Denial(), _ => Task.CompletedTask);

        Assert.Equal(activity.TraceId.ToHexString(), entry.TraceId);
    }
}
