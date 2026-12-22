using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.DTOs;

public sealed class AdminFailedNotificationsResponse
{
    public IReadOnlyList<AdminFailedNotificationResponse> Items { get; init; } = [];
}

public sealed class AdminFailedNotificationResponse
{
    public string Id { get; init; } = string.Empty;
    public string Type { get; init; } = string.Empty;
    public string EventId { get; init; } = string.Empty;
    public string? EventSlug { get; init; }
    public string? EventTitle { get; init; }
    public string? GroupName { get; init; }
    public int Attempts { get; init; }
    public DateTimeOffset FailedAt { get; init; }
    public string? LastError { get; init; }
    public int? RecipientsLeft { get; init; }

    public static string TypeOf(QueuedNotification notification) =>
        notification.Inbox.Type.ToString().ToLowerInvariant();

    public static AdminFailedNotificationResponse From(QueuedNotification notification, Event? night) => new()
    {
        Id = notification.Id,
        Type = TypeOf(notification),
        EventId = notification.EventId,
        EventSlug = night?.Slug,
        EventTitle = night?.Title ?? notification.Inbox.EventTitle,
        GroupName = notification.Inbox.GroupName,
        Attempts = notification.Attempts,
        FailedAt = notification.FailedAt ?? default,
        LastError = notification.LastError,
        RecipientsLeft = notification.RecipientsLeft
    };
}

public sealed class AdminNotificationDecisionRequest
{
    [StringLength(AdminModerationNote.MaxLength)]
    public string? Note { get; init; }
}
