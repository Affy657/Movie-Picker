using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;

public sealed class SecurityAlertMailer : ISecurityAlertMailer
{
    public const string QuotaScope = "security-alert-email";
    public const int MaxPerAccountPerDay = 5;

    private static readonly TimeSpan QuotaWindow = TimeSpan.FromDays(1);

    private readonly IEmailSender _emailSender;
    private readonly IRequestOriginAccessor _origin;
    private readonly ISharedQuota _quota;
    private readonly MoviePickerOptions _options;
    private readonly TimeProvider _clock;
    private readonly ILogger<SecurityAlertMailer> _logger;

    public SecurityAlertMailer(
        IEmailSender emailSender,
        IRequestOriginAccessor origin,
        ISharedQuota quota,
        IOptions<MoviePickerOptions> options,
        TimeProvider clock,
        ILogger<SecurityAlertMailer> logger)
    {
        _emailSender = emailSender;
        _origin = origin;
        _quota = quota;
        _options = options.Value;
        _clock = clock;
        _logger = logger;
    }

    public Task SendAsync(User user, SecurityAlert alert, Passkey? passkey = null, CancellationToken ct = default) =>
        DeliverAsync(
            user,
            SecurityAlertEmailFactory.TagOf(alert),
            site => SecurityAlertEmailFactory.Build(user, alert, passkey, _origin.GetOrigin(), _clock.GetUtcNow(), site),
            ct);

    public Task SendAddressChangedAsync(User formerly, string newAddress, CancellationToken ct = default) =>
        DeliverAsync(
            formerly,
            SecurityAlertEmailFactory.AddressChangedTag,
            site => SecurityAlertEmailFactory.BuildAddressChanged(
                formerly, newAddress, _options.ContactEmailAddress, _origin.GetOrigin().Language, site),
            ct);

    private async Task DeliverAsync(User user, string kind, Func<Uri, EmailMessage> compose, CancellationToken requestAborted)
    {
        if (string.IsNullOrWhiteSpace(user.Email))
            return;
        try
        {
            if (!await _quota.TryConsumeAsync(
                $"{QuotaScope}:{kind}", user.Id, MaxPerAccountPerDay, QuotaWindow, CancellationToken.None))
            {
                _logger.LogWarning("SecurityAlert: daily cap reached for {UserId} (kind={Kind})", LogText.SingleLine(user.Id), kind);
                return;
            }

            await _emailSender.SendAsync(compose(new Uri(_options.ResolvedWebBaseUrl())), CancellationToken.None);
            _logger.LogInformation("SecurityAlert: sent to {UserId} (kind={Kind})", LogText.SingleLine(user.Id), kind);
        }
        catch (Exception ex) when (ex is not OperationCanceledException || !requestAborted.IsCancellationRequested)
        {
            _logger.LogWarning(
                ex,
                "SecurityAlert: not delivered to {UserId} (kind={Kind}, status={Status})",
                LogText.SingleLine(user.Id),
                kind,
                (ex as EmailDeliveryException)?.StatusCode);
        }
    }
}
