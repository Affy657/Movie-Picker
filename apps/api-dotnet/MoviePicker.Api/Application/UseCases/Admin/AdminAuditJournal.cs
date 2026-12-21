using System.Diagnostics;
using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IAdminAuditJournal
{
    Task<AdminAuditEntry> RecordAsync(AdminAuditRecord record, Func<CancellationToken, Task> action, CancellationToken ct = default);
}

public sealed class AdminAuditJournal : IAdminAuditJournal
{
    private readonly IAdminAuditRepository _audit;
    private readonly IUnitOfWork _unitOfWork;
    private readonly TimeProvider _clock;
    private readonly ILogger<AdminAuditJournal> _logger;

    public AdminAuditJournal(
        IAdminAuditRepository audit,
        IUnitOfWork unitOfWork,
        TimeProvider clock,
        ILogger<AdminAuditJournal> logger)
    {
        _audit = audit;
        _unitOfWork = unitOfWork;
        _clock = clock;
        _logger = logger;
    }

    public async Task<AdminAuditEntry> RecordAsync(
        AdminAuditRecord record,
        Func<CancellationToken, Task> action,
        CancellationToken ct = default)
    {
        var traceId = Activity.Current?.TraceId.ToHexString();
        AdminAuditEntry? appended = null;
        await _unitOfWork.ExecuteAsync(async token =>
        {
            await action(token);
            var head = await _audit.GetHeadAsync(token);
            appended = AdminAuditChain.Next(head, record, _clock.GetUtcNow(), traceId);
            await _audit.AppendAsync(appended, token);
        }, ct);

        var entry = appended!;
        _logger.LogInformation(
            "AdminAudit seq={AdminAuditSeq} action={AdminAuditAction} hash={AdminAuditHash}",
            entry.Seq,
            AdminActionNames.Of(entry.Action),
            entry.Hash);
        return entry;
    }
}
