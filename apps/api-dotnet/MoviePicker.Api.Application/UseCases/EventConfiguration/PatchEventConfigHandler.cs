using System.Globalization;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.EventConfiguration;

public sealed partial class PatchEventConfigHandler : IPatchEventConfigHandler
{
    private readonly IEventRepository _events;
    private readonly IParticipantRepository _participants;
    private readonly IMovieRepository _movies;
    private readonly ICurrentUserAccessor _currentUserAccessor;
    private readonly EventAudienceNotifier _audience;
    private readonly IFriendGroupRepository _groups;
    private readonly IGroupNightAnnouncer _groupNightAnnouncer;
    private readonly IUnitOfWork _unitOfWork;
    private readonly TimeProvider _clock;
    private readonly IImposedThemeResolver _imposedThemes;

    public PatchEventConfigHandler(
        IEventRepository events,
        IParticipantRepository participants,
        IMovieRepository movies,
        ICurrentUserAccessor currentUserAccessor,
        EventAudienceNotifier audience,
        IFriendGroupRepository groups,
        IGroupNightAnnouncer groupNightAnnouncer,
        IUnitOfWork unitOfWork,
        TimeProvider clock,
        IImposedThemeResolver imposedThemes)
    {
        _events = events;
        _participants = participants;
        _movies = movies;
        _currentUserAccessor = currentUserAccessor;
        _audience = audience;
        _groups = groups;
        _groupNightAnnouncer = groupNightAnnouncer;
        _unitOfWork = unitOfWork;
        _clock = clock;
        _imposedThemes = imposedThemes;
    }

    public async Task<EventConfigResponse> HandleAsync(
        string slug,
        PatchEventConfigRequest request,
        CancellationToken ct = default)
    {
        var userId = _currentUserAccessor.GetUserId();
        var evt = await HostedEvent.LoadForHostEvenFinishedAsync(_events, userId, slug, ct);

        var hasConfigChange = HasConfigChange(request);
        var hasDateTimeChange = request.Date is not null || request.Time is not null;
        var hasTitleChange = request.Title is not null;
        var hasRecurrenceChange = request.Recurrence.HasValue || request.ClearRecurrence == true;
        var hasWinnerCountChange = request.WinnerCount.HasValue;
        var hasGroupChange = !string.IsNullOrWhiteSpace(request.GroupId) || request.ClearGroup == true;

        var now = _clock.GetUtcNow();
        var date = ResolveDate(request, evt.Date);
        var time = ResolveTime(request, evt.Time);
        EnsurePatchAllowed(evt, evt with { Date = date, Time = time }, now, hasConfigChange, hasDateTimeChange, hasTitleChange, hasRecurrenceChange);
        var chosenGroup = hasGroupChange ? await ResolveChosenGroupAsync(evt, request, userId, ct) : null;

        if (hasWinnerCountChange)
            EnsureWinnerCountAllowed(evt, now, request.WinnerCount!.Value);

        if (!hasConfigChange && !hasDateTimeChange && !hasTitleChange && !hasRecurrenceChange
            && !hasWinnerCountChange && !hasGroupChange)
            return EventConfigResponse.FromEvent(evt);

        var current = evt.Config ?? EventConfig.SavedWithoutSettings;
        var imposedTheme = request.ImposedTheme is null
            ? current.ImposedTheme
            : await _imposedThemes.ResolveAsync(request.ImposedTheme, current.ImposedTheme, ct);

        var nextConfig = new EventConfig
        {
            Theme = ResolveTheme(request, current.Theme),
            ThemeColor = ResolveThemeColor(request, current.ThemeColor),
            MaxProposalsPerParticipant = ResolveMaxProposals(request, current.MaxProposalsPerParticipant),
            MaxParticipants = ResolveMaxParticipants(request, current.MaxParticipants),
            MaxVotesPerParticipant = ResolveMaxVotes(request, current.MaxVotesPerParticipant),
            WheelMode = request.WheelMode ?? current.WheelMode,
            RichSharePreview = request.RichSharePreview ?? current.RichSharePreview,
            AllowSeries = request.AllowSeries ?? current.AllowSeries,
            AnonymousProposals = request.AnonymousProposals ?? current.AnonymousProposals,
            LetterboxdRatings = request.LetterboxdRatings ?? current.LetterboxdRatings,
            MaxAgeRating = EventConfigLimits.ResolveMaxAgeRating(
                new AgeLimitChange(request.MaxAgeRating, request.ClearMaxAgeRating == true, request.HideAdultTitles),
                current.MaxAgeRating),
            ImposedTheme = imposedTheme,
            WinnerCount = request.WinnerCount ?? current.WinnerCount
        };

        var title = ResolveTitle(request, evt.Title);
        var recurrence = ResolveRecurrence(request, evt.Recurrence);

        var updated = evt with
        {
            Title = title,
            Date = date,
            Time = time,
            Config = nextConfig,
            Recurrence = recurrence,
            RecurrenceAnchorDay = ResolveRecurrenceAnchorDay(evt, recurrence, date),
            GroupId = hasGroupChange ? chosenGroup?.Id : evt.GroupId,
            UpdatedAt = now
        };

        var participantLimit = request.MaxParticipants.HasValue ? nextConfig.MaxParticipants : null;
        var groupAnnouncement = chosenGroup is not null && chosenGroup.Id != evt.GroupId && !updated.IsFinished(now)
            ? await _groupNightAnnouncer.PrepareAsync(chosenGroup, userId!, evt, ct)
            : null;
        var announcements = new NightAnnouncements(
            TellsTheParticipants: (date != evt.Date || time != evt.Time) && request.NotifyParticipantsOfDateChange == true,
            ChangedBy: userId,
            Group: groupAnnouncement);
        var (saved, queued) = await SaveAsync(evt, updated, participantLimit, announcements, ct);

        await _audience.SendAsync(queued);

        return EventConfigResponse.FromEvent(saved);
    }

    private sealed record NightAnnouncements(bool TellsTheParticipants, string? ChangedBy, GroupNightAnnouncement? Group);

    private async Task<FriendGroup?> ResolveChosenGroupAsync(
        Event evt,
        PatchEventConfigRequest request,
        string? userId,
        CancellationToken ct)
    {
        if (!HostedEvent.IsCreator(evt, userId))
            throw Errors.CreatorOnlyNightGroup();
        if (request.ClearGroup == true || string.IsNullOrWhiteSpace(request.GroupId))
            return null;
        return await FriendGroupPolicy.RequireAsync(_groups, userId ?? string.Empty, request.GroupId.Trim(), ct);
    }

    private static EventAudienceMessage DateChangedMessage(Event evt) => new(
        evt.Id,
        new UserNotification
        {
            Type = UserNotificationType.EventDateChanged,
            EventId = evt.Id,
            EventSlug = evt.Slug,
            EventTitle = evt.Title
        },
        ServerCopy.Push.EventRescheduled(evt.Title).ToMessage(
            tag: $"event-date-changed-{evt.Id}",
            url: FrontRoutes.EventDetail(evt.Slug)));

    private static bool HasConfigChange(PatchEventConfigRequest request) =>
        request.Theme is not null
        || request.ThemeColor.HasValue
        || request.ClearThemeColor == true
        || request.MaxProposalsPerParticipant.HasValue
        || request.MaxParticipants.HasValue
        || request.MaxVotesPerParticipant.HasValue
        || request.WheelMode.HasValue
        || request.RichSharePreview.HasValue
        || request.AllowSeries.HasValue
        || request.AnonymousProposals.HasValue
        || request.LetterboxdRatings.HasValue
        || request.HideAdultTitles.HasValue
        || request.MaxAgeRating.HasValue
        || request.ClearMaxAgeRating == true
        || request.ImposedTheme is not null;

    private static RecurrenceFrequency? ResolveRecurrence(PatchEventConfigRequest request, RecurrenceFrequency? current)
    {
        if (request.ClearRecurrence == true)
            return null;
        return request.Recurrence ?? current;
    }

    private static int? ResolveRecurrenceAnchorDay(Event evt, RecurrenceFrequency? recurrence, string date)
    {
        if (recurrence is null)
            return null;

        if (evt.RecurrenceAnchorDay is { } anchor && recurrence == evt.Recurrence && date == evt.Date)
            return anchor;

        return DateOnly.TryParse(date, CultureInfo.InvariantCulture, DateTimeStyles.None, out var day)
            ? day.Day
            : evt.RecurrenceAnchorDay;
    }

    private static void EnsurePatchAllowed(
        Event evt,
        Event rescheduled,
        DateTimeOffset utcNow,
        bool hasConfigChange,
        bool hasDateTimeChange,
        bool hasTitleChange,
        bool hasRecurrenceChange)
    {
        if (hasConfigChange)
        {
            if (evt.IsFinished(utcNow))
                throw Errors.EventConfigLockedFinished();
            if (evt.HasWinner)
                throw Errors.EventConfigLockedWheel();
        }

        if (hasDateTimeChange && (evt.IsFinished(utcNow) || evt.HasWinner))
            throw Errors.EventDateLockedFinished();

        if (hasDateTimeChange)
            EventStartPolicy.EnsureSchedulable(rescheduled, utcNow);

        if (hasTitleChange && (evt.IsFinished(utcNow) || evt.HasWinner))
            throw Errors.EventTitleLockedFinished();

        if (hasRecurrenceChange && !string.IsNullOrEmpty(evt.NextOccurrenceEventId))
            throw Errors.RecurrenceNextOccurrenceExists();
    }

    private static string? ResolveTheme(PatchEventConfigRequest request, string? current) =>
        request.Theme is null ? current : EventConfigLimits.NormalizeTheme(request.Theme);

    private static void EnsureWinnerCountAllowed(Event evt, DateTimeOffset utcNow, int winnerCount)
    {
        EventConfigLimits.ResolveWinnerCount(winnerCount);

        if (evt.IsFinished(utcNow))
            throw Errors.WinnerCountLockedFinished();

        if (winnerCount < evt.Winners.Count)
            throw Errors.WinnerCountBelowDrawn(evt.Winners.Count);
    }

    private static int? ResolveThemeColor(PatchEventConfigRequest request, int? current)
    {
        if (request.ClearThemeColor == true)
            return null;
        if (!request.ThemeColor.HasValue)
            return current;

        var hue = request.ThemeColor.Value;
        if (hue < 0 || hue > 359)
            throw Errors.ThemeColorOutOfRange();
        return hue;
    }

    private static int? ResolveMaxProposals(PatchEventConfigRequest request, int? current) =>
        request.MaxProposalsPerParticipant.HasValue
            ? EventConfigLimits.ResolveLimit(
                request.MaxProposalsPerParticipant.Value,
                EventConfig.MaxProposalsPerParticipantCap,
                "maxProposalsPerParticipant")
            : current;

    private static int? ResolveMaxVotes(PatchEventConfigRequest request, int? current) =>
        request.MaxVotesPerParticipant.HasValue
            ? EventConfigLimits.ResolveLimit(request.MaxVotesPerParticipant.Value, null, "maxVotesPerParticipant")
            : current;

    private static int? ResolveMaxParticipants(PatchEventConfigRequest request, int? current) =>
        request.MaxParticipants.HasValue
            ? EventConfigLimits.ResolveLimit(
                request.MaxParticipants.Value,
                EventConfig.MaxParticipantsCap,
                "maxParticipants")
            : current;

    private async Task<(Event Saved, IReadOnlyList<QueuedNotification?> Queued)> SaveAsync(
        Event evt,
        Event updated,
        int? participantLimit,
        NightAnnouncements announcements,
        CancellationToken ct)
    {
        var changesAnonymity = evt.HasAnonymousProposals != updated.HasAnonymousProposals;
        var saved = updated;
        IReadOnlyList<QueuedNotification?> queued = [];
        await _unitOfWork.ExecuteAsync(
            async token =>
            {
                saved = participantLimit is not null || changesAnonymity
                    ? await SaveUnderEventLockAsync(updated, participantLimit, changesAnonymity, token)
                    : await _events.UpdateAsync(updated, token);
                queued =
                [
                    announcements.TellsTheParticipants
                        ? await _audience.QueueForParticipantsAsync(DateChangedMessage(saved), announcements.ChangedBy, token)
                        : null,
                    await _groupNightAnnouncer.QueueAsync(announcements.Group, saved, token)
                ];
            },
            ct);
        return (saved, queued);
    }

    private async Task<Event> SaveUnderEventLockAsync(
        Event updated,
        int? participantLimit,
        bool changesAnonymity,
        CancellationToken ct)
    {
        await _events.LockForWriteAsync(updated.Id, ct);
        if (participantLimit is { } limit)
        {
            var currentCount = await _participants.CountByEventIdAsync(updated.Id, ct);
            if (limit < currentCount)
                throw Errors.ParticipantLimitBelowCurrent(limit, currentCount);
        }
        if (changesAnonymity && await _movies.CountByEventIdAsync(updated.Id, ct) > 0)
            throw Errors.AnonymousProposalsLocked();
        return await _events.UpdateAsync(updated, ct);
    }

    private static string ResolveTitle(PatchEventConfigRequest request, string current)
    {
        if (request.Title is null)
            return current;
        var trimmed = EventStartPolicy.CleanTitle(request.Title);
        if (trimmed.Length > 200)
            throw Errors.EventTitleTooLong(200);
        return trimmed;
    }

    private static string ResolveDate(PatchEventConfigRequest request, string current)
    {
        if (request.Date is null)
            return current;
        if (!DatePatternRegex().IsMatch(request.Date)
            || !DateOnly.TryParse(request.Date, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out _))
            throw Errors.InvalidDateFormat();
        return request.Date;
    }

    private static string ResolveTime(PatchEventConfigRequest request, string current)
    {
        if (request.Time is null)
            return current;
        if (!TimePatternRegex().IsMatch(request.Time)
            || !TimeOnly.TryParse(request.Time, System.Globalization.CultureInfo.InvariantCulture, System.Globalization.DateTimeStyles.None, out _))
            throw Errors.InvalidTimeFormat();
        return request.Time;
    }

    [System.Text.RegularExpressions.GeneratedRegex(@"^\d{4}-\d{2}-\d{2}$")]
    private static partial System.Text.RegularExpressions.Regex DatePatternRegex();

    [System.Text.RegularExpressions.GeneratedRegex(@"^\d{2}:\d{2}$")]
    private static partial System.Text.RegularExpressions.Regex TimePatternRegex();
}
