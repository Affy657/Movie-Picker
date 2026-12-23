using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Application.UseCases.Shared;

namespace MoviePicker.Api.Application.UseCases.Notifications;

public interface INotificationOutboxPass
{
    Task<NotificationOutboxPassResult> RunAsync(CancellationToken ct = default);
}

public sealed record NotificationOutboxPassResult(int Delivered, int Postponed, int Abandoned);

public sealed class NotificationOutboxPass : INotificationOutboxPass
{
    public const int MaxEntriesPerPass = 100;

    public const int MaxAttempts = 6;

    public static readonly TimeSpan DeliveryLease = TimeSpan.FromMinutes(2);

    public static readonly TimeSpan MaxAge = TimeSpan.FromHours(24);

    public static readonly TimeSpan FailedRetention = TimeSpan.FromDays(30);

    private readonly INotificationOutboxRepository _outbox;
    private readonly EventAudienceNotifier _audience;
    private readonly IAdminAlerts _alerts;
    private readonly ILogger<NotificationOutboxPass> _logger;
    private readonly TimeProvider _clock;

    public NotificationOutboxPass(
        INotificationOutboxRepository outbox,
        EventAudienceNotifier audience,
        IAdminAlerts alerts,
        ILogger<NotificationOutboxPass> logger,
        TimeProvider clock)
    {
        _outbox = outbox;
        _audience = audience;
        _alerts = alerts;
        _logger = logger;
        _clock = clock;
    }

    public static TimeSpan RetryDelayAfter(int attempts) =>
        TimeSpan.FromMinutes(Math.Pow(2, Math.Clamp(attempts - 1, 0, MaxAttempts)));

    public async Task<NotificationOutboxPassResult> RunAsync(CancellationToken ct = default)
    {
        var delivered = 0;
        var postponed = 0;
        var abandoned = 0;
        for (var taken = 0; taken < MaxEntriesPerPass; taken++)
        {
            var now = _clock.GetUtcNow();
            var queued = await _outbox.ClaimNextDueAsync(now, DeliveryLease, ct);
            if (queued is null)
                break;

            if (queued.Attempts > MaxAttempts || now - queued.CreatedAt > MaxAge)
            {
                await AbandonAsync(queued, now, ct);
                abandoned++;
            }
            else if (await TryDeliverAsync(queued, now, ct))
            {
                delivered++;
            }
            else
            {
                postponed++;
            }
        }
        return new NotificationOutboxPassResult(delivered, postponed, abandoned);
    }

    private async Task<bool> TryDeliverAsync(QueuedNotification queued, DateTimeOffset now, CancellationToken ct)
    {
        try
        {
            await _audience.DeliverAsync(queued, ct);
            return true;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            var retryAt = now + RetryDelayAfter(queued.Attempts);
            _logger.LogWarning(
                ex,
                "{Type} notification for movie night {EventId} failed on attempt {Attempt}, retried at {RetryAt}",
                queued.Inbox.Type,
                queued.EventId,
                queued.Attempts,
                retryAt);
            await _outbox.PostponeAsync(queued.Id, retryAt, NotificationFailures.CodeOf(ex), ct);
            return false;
        }
    }

    private async Task AbandonAsync(QueuedNotification queued, DateTimeOffset now, CancellationToken ct)
    {
        var attempts = queued.Attempts - 1;
        _logger.LogError(
            "{Type} notification for movie night {EventId} abandoned after {Attempts} attempts ({LastError}), queued at {QueuedAt}, kept for the administration console",
            queued.Inbox.Type,
            queued.EventId,
            attempts,
            queued.LastError,
            queued.CreatedAt);
        await _outbox.MarkFailedAsync(queued.Id, now, attempts, ct);
        await _alerts.NotificationAbandonedAsync(queued.Id, queued.Inbox.EventTitle, ct);
    }
}
