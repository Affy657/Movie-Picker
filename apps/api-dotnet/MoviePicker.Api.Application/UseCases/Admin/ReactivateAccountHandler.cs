using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IReactivateAccountHandler
{
    Task HandleAsync(string adminUserId, string accountId, AdminReactivateAccountRequest request, CancellationToken ct = default);
}

public sealed class ReactivateAccountHandler : IReactivateAccountHandler
{
    private readonly IUserRepository _users;
    private readonly IAdminAuditJournal _journal;
    private readonly ModerationNotices _notices;
    private readonly TimeProvider _clock;

    public ReactivateAccountHandler(
        IUserRepository users,
        IAdminAuditJournal journal,
        ModerationNotices notices,
        TimeProvider clock)
    {
        _users = users;
        _journal = journal;
        _notices = notices;
        _clock = clock;
    }

    public async Task HandleAsync(string adminUserId, string accountId, AdminReactivateAccountRequest request, CancellationToken ct = default)
    {
        Suspended(await _users.GetByIdAsync(accountId, ct));

        var now = _clock.GetUtcNow();
        User? reactivated = null;
        await _journal.RecordAsync(
            new AdminAuditRecord(adminUserId, AdminAction.AdminAccountReactivated, accountId, ModerationAuditReason.OfAccount(rule: null, request.Note)),
            async token =>
            {
                var current = Suspended(await _users.GetByIdAsync(accountId, token));
                reactivated = await _users.UpdateAsync(current with { Suspension = null, UpdatedAt = now }, token);
            },
            ct);

        await _notices.TellReactivatedAsync(reactivated!, now);
    }

    private static User Suspended(User? account)
    {
        if (account is null)
            throw Errors.UserNotFound();
        return account.Suspension is not null ? account : throw Errors.AccountNotSuspended();
    }
}
