using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IRecordAdminConsoleDenialHandler
{
    Task HandleAsync(string adminUserId, string? sessionMethod, CancellationToken ct = default);
}

public sealed class RecordAdminConsoleDenialHandler : IRecordAdminConsoleDenialHandler
{
    private const string UnknownMethod = "unknown";

    private readonly IAdminAuditJournal _journal;

    public RecordAdminConsoleDenialHandler(IAdminAuditJournal journal) => _journal = journal;

    public Task HandleAsync(string adminUserId, string? sessionMethod, CancellationToken ct = default) =>
        _journal.RecordAsync(
            new AdminAuditRecord(adminUserId, AdminAction.ConsoleAccessDenied, Reason: sessionMethod ?? UnknownMethod),
            _ => Task.CompletedTask,
            ct);
}
