using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IRecordAdminConsoleDenialHandler
{
    Task HandleAsync(string adminUserId, string? sessionMethod, string sessionKey, CancellationToken ct = default);
}

public sealed class RecordAdminConsoleDenialHandler : IRecordAdminConsoleDenialHandler
{
    public const string QuotaScope = "admin-console-denial";

    private const string UnknownMethod = "unknown";

    private static readonly TimeSpan QuotaWindow = TimeSpan.FromHours(1);

    private readonly IAdminAuditJournal _journal;
    private readonly ISharedQuota _quota;

    public RecordAdminConsoleDenialHandler(IAdminAuditJournal journal, ISharedQuota quota)
    {
        _journal = journal;
        _quota = quota;
    }

    public async Task HandleAsync(string adminUserId, string? sessionMethod, string sessionKey, CancellationToken ct = default)
    {
        if (!await _quota.TryConsumeAsync(QuotaScope, sessionKey, 1, QuotaWindow, ct))
            return;
        try
        {
            await _journal.RecordAsync(
                new AdminAuditRecord(adminUserId, AdminAction.ConsoleAccessDenied, Reason: sessionMethod ?? UnknownMethod),
                _ => Task.CompletedTask,
                ct);
        }
        catch
        {
            await _quota.ReleaseAsync(QuotaScope, sessionKey, QuotaWindow, CancellationToken.None);
            throw;
        }
    }
}
