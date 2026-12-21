using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Notifications;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed class OpenGroupAvailabilityPollHandler : IOpenGroupAvailabilityPollHandler
{
    public const string AuthorQuotaScope = "group-poll-announce";

    public const int MaxAnnouncementsPerAuthorPerGroupPerDay = 5;

    private static readonly TimeSpan AuthorQuotaWindow = TimeSpan.FromHours(24);

    private readonly IFriendGroupRepository _groups;
    private readonly IUserRepository _users;
    private readonly EventAudienceNotifier _notifier;
    private readonly ISharedQuota _quota;
    private readonly IUnitOfWork _unitOfWork;
    private readonly ILogger<OpenGroupAvailabilityPollHandler> _logger;
    private readonly TimeProvider _clock;

    public OpenGroupAvailabilityPollHandler(
        IFriendGroupRepository groups,
        IUserRepository users,
        EventAudienceNotifier notifier,
        ISharedQuota quota,
        IUnitOfWork unitOfWork,
        ILogger<OpenGroupAvailabilityPollHandler> logger,
        TimeProvider clock)
    {
        _groups = groups;
        _users = users;
        _notifier = notifier;
        _quota = quota;
        _unitOfWork = unitOfWork;
        _logger = logger;
        _clock = clock;
    }

    public async Task<GroupAvailabilityPollResponse> HandleAsync(
        string userId,
        string groupId,
        OpenGroupAvailabilityPollRequest request,
        CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        var now = _clock.StorageNow();
        var title = GroupAvailabilityPollPolicy.CleanTitle(request.Title);
        var slots = GroupAvailabilityPollPolicy.Slots(request.Slots, now);
        if (group.OpenPoll(now) is not null)
            throw Errors.AvailabilityPollAlreadyOpen();
        await _users.RequireAccountAsync(userId, ct);

        var poll = new AvailabilityPoll
        {
            Id = Guid.NewGuid().ToString("N"),
            AuthorUserId = userId,
            Title = title,
            Slots = slots,
            CreatedAt = now,
            ClosesAt = AvailabilityPoll.ClosingTimeOf(slots)
        };
        var announcement = await PrepareAnnouncementAsync(group, poll, ct);
        var opening = new PollOpening();
        await _unitOfWork.ExecuteAsync(
            async token =>
            {
                opening.Opened = await _groups.OpenAvailabilityPollAsync(group.Id, poll, now, token);
                opening.Queued = opening.Opened && announcement is not null
                    ? await _notifier.QueueForUsersAsync(announcement.Recipients, announcement.Message, token)
                    : null;
            },
            ct);
        if (!opening.Opened)
        {
            _ = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
            throw Errors.AvailabilityPollAlreadyOpen();
        }

        await _notifier.SendAsync(opening.Queued);
        return GroupAvailabilityPollResponse.From(group, poll, userId, now);
    }

    private sealed class PollOpening
    {
        public bool Opened { get; set; }

        public QueuedNotification? Queued { get; set; }
    }

    private sealed record PollAnnouncement(IReadOnlyList<string> Recipients, EventAudienceMessage Message);

    private async Task<PollAnnouncement?> PrepareAnnouncementAsync(FriendGroup group, AvailabilityPoll poll, CancellationToken ct)
    {
        try
        {
            var recipients = GroupNightAnnouncer.Recipients(group, poll.AuthorUserId);
            if (recipients.Count == 0)
                return null;
            if (!await _quota.TryConsumeAsync(
                    AuthorQuotaScope, $"{poll.AuthorUserId}|{group.Id}", MaxAnnouncementsPerAuthorPerGroupPerDay, AuthorQuotaWindow, ct))
            {
                _logger.LogInformation("Poll {PollId} of group {GroupId} was opened past the daily announcements", poll.Id, group.Id);
                return null;
            }

            var author = await _users.GetByIdAsync(poll.AuthorUserId, ct);
            var inbox = new UserNotification
            {
                Type = UserNotificationType.GroupPoll,
                GroupId = group.Id,
                GroupName = group.Name,
                IsRead = false
            }.WithActor(author);
            var push = ServerCopy.Push.GroupPoll(author?.DisplayName, group.Name, poll.Slots.Count)
                .ToMessage(tag: $"group-poll-{poll.Id}", url: FrontRoutes.Group(group.Id));
            return new PollAnnouncement(recipients, new EventAudienceMessage(poll.Id, inbox, push));
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Group {GroupId} will not be told about availability poll {PollId}", group.Id, poll.Id);
            return null;
        }
    }
}
