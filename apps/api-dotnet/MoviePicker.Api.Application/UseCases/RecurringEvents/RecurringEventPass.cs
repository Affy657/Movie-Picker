using System.Globalization;
using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Services;

namespace MoviePicker.Api.Application.UseCases.RecurringEvents;

public interface IRecurringEventPass
{
    Task<RecurringEventPassResult> RunAsync(CancellationToken ct = default);

    Task<RecurringEventPassResult> RunForCreatorAsync(string creatorUserId, CancellationToken ct = default);
}

public sealed record RecurringEventPassResult(int Candidates, int Created, int Stopped, int Failed = 0);

public sealed class RecurringEventPass : IRecurringEventPass
{
    private readonly IEventRepository _events;
    private readonly IParticipantRepository _participants;
    private readonly IUserRepository _users;
    private readonly IFriendGroupRepository _groups;
    private readonly IGroupNightAnnouncer _groupNightAnnouncer;
    private readonly IUnitOfWork _unitOfWork;
    private readonly TimeProvider _clock;
    private readonly ILogger<RecurringEventPass> _logger;

    public RecurringEventPass(
        IEventRepository events,
        IParticipantRepository participants,
        IUserRepository users,
        IFriendGroupRepository groups,
        IGroupNightAnnouncer groupNightAnnouncer,
        IUnitOfWork unitOfWork,
        TimeProvider clock,
        ILogger<RecurringEventPass> logger)
    {
        _events = events;
        _participants = participants;
        _users = users;
        _groups = groups;
        _groupNightAnnouncer = groupNightAnnouncer;
        _unitOfWork = unitOfWork;
        _clock = clock;
        _logger = logger;
    }

    public Task<RecurringEventPassResult> RunAsync(CancellationToken ct = default) =>
        SweepAsync(null, ct);

    public Task<RecurringEventPassResult> RunForCreatorAsync(string creatorUserId, CancellationToken ct = default) =>
        string.IsNullOrWhiteSpace(creatorUserId)
            ? Task.FromResult(new RecurringEventPassResult(0, 0, 0))
            : SweepAsync(creatorUserId.Trim(), ct);

    private async Task<RecurringEventPassResult> SweepAsync(string? creatorUserId, CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        var today = EventRecurrence.TodayInParis(now);

        IReadOnlyList<Event> candidates;
        try
        {
            candidates = await _events.ListRecurringAwaitingNextOccurrenceAsync(creatorUserId, ct);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Failed to reload the recurring movie nights awaiting an occurrence");
            return new RecurringEventPassResult(0, 0, 0, Failed: 1);
        }

        var created = 0;
        var stopped = 0;
        var failed = 0;

        foreach (var parent in candidates)
        {
            switch (await AdvanceSeriesAsync(parent, now, today, ct))
            {
                case SeriesStep.Created:
                    created++;
                    break;
                case SeriesStep.Stopped:
                    stopped++;
                    break;
                case SeriesStep.Failed:
                    failed++;
                    break;
            }
        }

        return new RecurringEventPassResult(candidates.Count, created, stopped, failed);
    }

    private enum SeriesStep
    {
        Skipped,
        Created,
        Stopped,
        Failed
    }

    private async Task<SeriesStep> AdvanceSeriesAsync(Event parent, DateTimeOffset now, DateOnly today, CancellationToken ct)
    {
        if (SlotAwaitingItsSuccessor(parent, now) is not { } slot)
            return SeriesStep.Skipped;

        if (EventRecurrence.NextDate(slot.Date, slot.Frequency, today, parent.RecurrenceAnchorDay) is not { } nextDate)
        {
            await StopSeriesAsync(parent, now, "series dormant beyond the catch-up limit", ct);
            return SeriesStep.Stopped;
        }

        var nextDay = nextDate.ToString(EventSchedule.DateFormat, CultureInfo.InvariantCulture);
        if (EventSchedule.WellFormedTimeOn(nextDay, parent.Time) is not { } nextTime)
        {
            await StopSeriesAsync(parent, now, "time of the series unreadable", ct);
            return SeriesStep.Stopped;
        }

        var host = string.IsNullOrWhiteSpace(parent.CreatorUserId)
            ? null
            : await _users.GetByIdAsync(parent.CreatorUserId, ct);

        if (host is null)
        {
            await StopSeriesAsync(parent, now, "host not found", ct);
            return SeriesStep.Stopped;
        }

        return await TryCreateNextOccurrenceAsync(parent, host, nextDay, nextTime, now, ct) switch
        {
            OccurrenceOutcome.Created => SeriesStep.Created,
            OccurrenceOutcome.Failed => SeriesStep.Failed,
            _ => SeriesStep.Skipped
        };
    }

    private static (RecurrenceFrequency Frequency, DateOnly Date)? SlotAwaitingItsSuccessor(Event parent, DateTimeOffset now)
    {
        if (parent.Recurrence is not { } frequency
            || !string.IsNullOrEmpty(parent.NextOccurrenceEventId)
            || parent.Lifecycle(now) is not (EventLifecycle.Pending or EventLifecycle.Finished))
            return null;

        return DateOnly.TryParse(parent.Date, CultureInfo.InvariantCulture, DateTimeStyles.None, out var date)
            ? (frequency, date)
            : null;
    }

    private enum OccurrenceOutcome
    {
        Created,
        CreatedElsewhere,
        Failed
    }

    private async Task<OccurrenceOutcome> TryCreateNextOccurrenceAsync(
        Event parent,
        User host,
        string nextDay,
        string nextTime,
        DateTimeOffset now,
        CancellationToken ct)
    {
        FriendGroup? group;
        try
        {
            group = string.IsNullOrEmpty(parent.GroupId) ? null : await _groups.GetAsync(host.Id, parent.GroupId, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogError(ex, "Group of movie night {EventId} could not be read", parent.Id);
            return OccurrenceOutcome.Failed;
        }

        var next = parent with
        {
            Id = string.Empty,
            Date = nextDay,
            Time = nextTime,
            Slug = SlugGenerator.NewSlug(),
            RecapSlug = SlugGenerator.NewSlug(),
            ClosedAt = null,
            Winners = [],
            WinnerAnnouncedAt = null,
            WatchlistCleanedAt = null,
            CoHostUserIds = [],
            RecurrenceParentEventId = parent.Id,
            NextOccurrenceEventId = null,
            CreationRequestId = null,
            GroupId = group?.Id,
            CreatedAt = now,
            UpdatedAt = now,
            Version = 0
        };

        Event occurrence = null!;
        QueuedNotification? groupAnnouncement = null;
        var announcement = group is null ? null : await _groupNightAnnouncer.PrepareAsync(group, host.Id, existingNight: null, ct);
        try
        {
            await _unitOfWork.ExecuteAsync(
                async token =>
                {
                    occurrence = await _events.AddAsync(next, token);
                    await _participants.AddAsync(
                        new Participant
                        {
                            Id = string.Empty,
                            EventId = occurrence.Id,
                            Pseudo = HostPseudo(host),
                            UserId = host.Id,
                            CreatedAt = now,
                            UpdatedAt = now
                        },
                        token);
                    await _events.UpdateAsync(
                        parent with { NextOccurrenceEventId = occurrence.Id, UpdatedAt = now },
                        token);
                    groupAnnouncement = await _groupNightAnnouncer.QueueAsync(announcement, occurrence, token);
                },
                ct);
        }
        catch (ConflictException conflict)
        {
            if (await WasCreatedElsewhereAsync(parent.Id, ct))
                return OccurrenceOutcome.CreatedElsewhere;

            _logger.LogError(
                conflict,
                "Next occurrence of movie night {EventId} not created: the transaction gave up",
                parent.Id);
            return OccurrenceOutcome.Failed;
        }
        catch (Exception ex)
        {
            _logger.LogError(
                ex,
                "Failed to create the next occurrence of movie night {EventId}",
                parent.Id);
            return OccurrenceOutcome.Failed;
        }

        _logger.LogInformation(
            "Next occurrence created for movie night {EventId} on {Date}",
            parent.Id,
            next.Date);

        await _groupNightAnnouncer.SendAsync(groupAnnouncement);

        return OccurrenceOutcome.Created;
    }

    private async Task<bool> WasCreatedElsewhereAsync(string parentId, CancellationToken ct)
    {
        try
        {
            var reloaded = await _events.ListByIdsAsync([parentId], ct);
            return reloaded.Any(evt => !string.IsNullOrEmpty(evt.NextOccurrenceEventId));
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Movie night {EventId} could not be reloaded after a conflict", parentId);
            return false;
        }
    }

    private async Task StopSeriesAsync(Event parent, DateTimeOffset now, string reason, CancellationToken ct)
    {
        try
        {
            await _events.UpdateAsync(parent with { Recurrence = null, UpdatedAt = now }, ct);
            _logger.LogInformation(
                "Recurrence stopped on movie night {EventId}: {Reason}",
                parent.Id,
                reason);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to stop the recurrence on movie night {EventId}", parent.Id);
        }
    }

    private static string HostPseudo(User host)
    {
        var pseudo = string.IsNullOrWhiteSpace(host.DisplayName)
            ? host.Email.Split('@')[0]
            : host.DisplayName.Trim();
        return string.IsNullOrEmpty(pseudo) ? "Participant" : pseudo;
    }
}
