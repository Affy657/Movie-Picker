using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Passkeys;

namespace MoviePicker.Api.Application.UseCases.Auth.Passkeys;

public interface IManagePasskeysHandler
{
    Task<PasskeyListResponse> ListAsync(string userId, CancellationToken ct = default);

    Task<PasskeyResponse> RenameAsync(string userId, string passkeyId, string name, CancellationToken ct = default);

    Task DeleteAsync(
        string userId,
        string passkeyId,
        bool recentlyAuthenticated,
        bool openedByPasskey = false,
        CancellationToken ct = default);

    Task SnoozePromptAsync(string userId, CancellationToken ct = default);
}

public sealed class ManagePasskeysHandler : IManagePasskeysHandler
{
    private readonly IUserRepository _users;
    private readonly AdminPasskeyChanges _adminPasskeys;
    private readonly ISecurityAlertMailer _securityAlerts;
    private readonly TimeProvider _clock;
    private readonly ILogger<ManagePasskeysHandler> _logger;

    public ManagePasskeysHandler(
        IUserRepository users,
        AdminPasskeyChanges adminPasskeys,
        ISecurityAlertMailer securityAlerts,
        TimeProvider clock,
        ILogger<ManagePasskeysHandler> logger)
    {
        _users = users;
        _adminPasskeys = adminPasskeys;
        _securityAlerts = securityAlerts;
        _clock = clock;
        _logger = logger;
    }

    public async Task<PasskeyListResponse> ListAsync(string userId, CancellationToken ct = default)
    {
        var user = await LoadAsync(userId, ct);
        return new PasskeyListResponse
        {
            Items = user.Passkeys.OrderByDescending(p => p.CreatedAt).Select(PasskeyMapping.ToResponse).ToList()
        };
    }

    public async Task<PasskeyResponse> RenameAsync(string userId, string passkeyId, string name, CancellationToken ct = default)
    {
        var cleaned = PasskeyRules.CleanName(name) ?? throw Errors.PasskeyNameInvalid();
        var user = await LoadAsync(userId, ct);
        var passkey = Find(user, passkeyId);

        var renamed = passkey with { Name = cleaned };
        await _users.UpdateAsync(user with
        {
            Passkeys = user.Passkeys.Select(p => p.Id == passkeyId ? renamed : p).ToList(),
            UpdatedAt = _clock.GetUtcNow()
        }, ct);
        return PasskeyMapping.ToResponse(renamed);
    }

    public async Task DeleteAsync(
        string userId,
        string passkeyId,
        bool recentlyAuthenticated,
        bool openedByPasskey = false,
        CancellationToken ct = default)
    {
        var user = await LoadAsync(userId, ct);
        var passkey = Find(user, passkeyId);
        if (!PasskeyRules.CanRemove(user, passkeyId))
            throw Errors.LastLoginMethod();
        _adminPasskeys.RequirePasskeySession(user, openedByPasskey, recentlyAuthenticated);
        if (!recentlyAuthenticated)
            throw Errors.ReauthenticationRequired();

        await _adminPasskeys.SaveAsync(
            user,
            AdminAction.AdminPasskeyRemoved,
            passkeyId,
            token => _users.UpdateAsync(user with
            {
                Passkeys = user.Passkeys.Where(p => p.Id != passkeyId).ToList(),
                UpdatedAt = _clock.GetUtcNow()
            }, token),
            ct);
        if (!_adminPasskeys.IsAdmin(user))
            await _securityAlerts.SendAsync(user, SecurityAlert.PasskeyRemoved, passkey, ct);
        _logger.LogInformation("Passkey removed for {UserId}", LogText.SingleLine(user.Id));
    }

    public async Task SnoozePromptAsync(string userId, CancellationToken ct = default)
    {
        var user = await LoadAsync(userId, ct);
        var now = _clock.GetUtcNow();
        await _users.UpdateAsync(user with { PasskeyPromptSnoozedUntil = PasskeyRules.SnoozeEnd(now), UpdatedAt = now }, ct);
    }

    private async Task<User> LoadAsync(string userId, CancellationToken ct) =>
        await _users.GetByIdAsync(userId, ct) ?? throw Errors.UserNotFound();

    private static Passkey Find(User user, string passkeyId) =>
        user.Passkeys.FirstOrDefault(p => p.Id == passkeyId) ?? throw Errors.PasskeyNotFound();
}
