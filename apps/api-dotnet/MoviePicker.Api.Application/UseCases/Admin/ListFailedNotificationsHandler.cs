using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Admin;

public interface IListFailedNotificationsHandler
{
    Task<AdminFailedNotificationsResponse> HandleAsync(CancellationToken ct = default);
}

public sealed class ListFailedNotificationsHandler : IListFailedNotificationsHandler
{
    public const int MaxItems = 50;

    private readonly INotificationOutboxRepository _outbox;
    private readonly IEventRepository _events;

    public ListFailedNotificationsHandler(INotificationOutboxRepository outbox, IEventRepository events)
    {
        _outbox = outbox;
        _events = events;
    }

    public async Task<AdminFailedNotificationsResponse> HandleAsync(CancellationToken ct = default)
    {
        var failed = await _outbox.ListFailedAsync(MaxItems, ct);
        var nightIds = failed
            .Select(notification => notification.Inbox.EventId)
            .OfType<string>()
            .Distinct(StringComparer.Ordinal)
            .ToList();
        IReadOnlyList<Event> found = nightIds.Count == 0 ? [] : await _events.ListByIdsAsync(nightIds, ct);
        var nights = found.ToDictionary(night => night.Id, StringComparer.Ordinal);
        return new AdminFailedNotificationsResponse
        {
            Items = failed
                .Select(notification => AdminFailedNotificationResponse.From(
                    notification,
                    notification.Inbox.EventId is { } nightId ? nights.GetValueOrDefault(nightId) : null))
                .ToList()
        };
    }

    internal static async Task<QueuedNotification> FailedAsync(
        INotificationOutboxRepository outbox,
        string notificationId,
        CancellationToken ct)
    {
        var notification = await outbox.GetAsync(notificationId, ct) ?? throw Errors.FailedNotificationNotFound();
        return notification.HasFailed ? notification : throw Errors.NotificationNotFailed();
    }
}
