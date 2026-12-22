using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public sealed record QueuedNotification
{
    public static readonly DateTimeOffset NeverDue = DateTimeOffset.MaxValue;

    public string Id { get; init; } = string.Empty;

    public required string EventId { get; init; }

    public IReadOnlyList<string>? RecipientUserIds { get; init; }

    public string? ExceptUserId { get; init; }

    public IReadOnlyList<string> DeliveredUserIds { get; init; } = [];

    public required UserNotification Inbox { get; init; }

    public required PushMessage Push { get; init; }

    public required DateTimeOffset CreatedAt { get; init; }

    public required DateTimeOffset AvailableAt { get; init; }

    public int Attempts { get; init; }

    public string? LastError { get; init; }

    public DateTimeOffset? FailedAt { get; init; }

    public bool GoesToTheParticipants => RecipientUserIds is null;

    public bool HasFailed => FailedAt is not null;

    public int? RecipientsLeft =>
        RecipientUserIds is { } recipients
            ? recipients.Except(DeliveredUserIds, StringComparer.Ordinal).Count()
            : null;
}

public interface INotificationOutboxRepository
{
    Task<QueuedNotification> AddAsync(QueuedNotification notification, CancellationToken ct = default);

    Task<QueuedNotification?> GetAsync(string id, CancellationToken ct = default);

    Task<QueuedNotification?> ClaimNextDueAsync(DateTimeOffset now, TimeSpan lease, CancellationToken ct = default);

    Task PostponeAsync(string id, DateTimeOffset availableAt, string? lastError = null, CancellationToken ct = default);

    Task RecordLastErrorAsync(string id, string lastError, CancellationToken ct = default);

    Task MarkFailedAsync(string id, DateTimeOffset failedAt, int attempts, CancellationToken ct = default);

    Task<IReadOnlyList<QueuedNotification>> ListFailedAsync(int limit, CancellationToken ct = default);

    Task<QueuedNotification?> RequeueFailedAsync(string id, DateTimeOffset queuedAt, DateTimeOffset availableAt, CancellationToken ct = default);

    Task<bool> DeleteFailedAsync(string id, CancellationToken ct = default);

    Task MarkDeliveredAsync(string id, IReadOnlyCollection<string> userIds, CancellationToken ct = default);

    Task DeleteAsync(string id, CancellationToken ct = default);

    Task<long> DeleteByEventIdAsync(string eventId, CancellationToken ct = default);
}
