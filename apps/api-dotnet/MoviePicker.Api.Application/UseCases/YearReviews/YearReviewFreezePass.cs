using Microsoft.Extensions.Logging;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.YearReviews;

public interface IYearReviewFreezePass
{
    Task<int> RunAsync(CancellationToken ct = default);
}

public sealed class YearReviewFreezePass : IYearReviewFreezePass
{
    private const int January = 1;

    private readonly IEventRepository _events;
    private readonly IParticipantRepository _participants;
    private readonly IFriendGroupRepository _groups;
    private readonly IYearReviewSnapshotRepository _snapshots;
    private readonly IGetPersonalYearReviewHandler _personal;
    private readonly GroupYearReviewReader _group;
    private readonly TimeProvider _clock;
    private readonly ILogger<YearReviewFreezePass> _logger;

    public YearReviewFreezePass(
        IEventRepository events,
        IParticipantRepository participants,
        IFriendGroupRepository groups,
        IYearReviewSnapshotRepository snapshots,
        IGetPersonalYearReviewHandler personal,
        GroupYearReviewReader group,
        TimeProvider clock,
        ILogger<YearReviewFreezePass> logger)
    {
        _events = events;
        _participants = participants;
        _groups = groups;
        _snapshots = snapshots;
        _personal = personal;
        _group = group;
        _clock = clock;
        _logger = logger;
    }

    public async Task<int> RunAsync(CancellationToken ct = default)
    {
        var now = _clock.GetUtcNow();
        if (now.UtcDateTime.Month != January)
            return 0;

        var year = now.UtcDateTime.Year - 1;
        var nights = (await _events.ListWithWinnerEndingBetweenAsync(new DateTimeOffset(year, 1, 1, 0, 0, 0, TimeSpan.Zero).AddDays(-1), now, ct))
            .Where(night => YearReviewCalendar.Holds(night, year, now))
            .ToList();
        if (nights.Count == 0)
            return 0;

        var frozen = await FreezeAccountsAsync(nights, year, ct) + await FreezeGroupsAsync(nights, year, ct);
        if (frozen > 0)
            _logger.LogInformation("Year review {Year}: {Count} review(s) frozen", year, frozen);
        return frozen;
    }

    private async Task<int> FreezeAccountsAsync(List<Event> nights, int year, CancellationToken ct)
    {
        var done = await _snapshots.ListFrozenSubjectIdsAsync(YearReviewSubject.Personal, year, ct);
        var accountIds = (await _participants.ListByEventIdsAsync(nights.Select(night => night.Id).ToList(), ct))
            .Select(participant => participant.UserId)
            .OfType<string>()
            .Where(userId => !done.Contains(userId))
            .Distinct(StringComparer.Ordinal)
            .ToList();

        var frozen = 0;
        foreach (var userId in accountIds)
        {
            if (await TryFreezeAsync(() => _personal.HandleAsync(userId, year, ct), "account", userId))
                frozen++;
        }
        return frozen;
    }

    private async Task<int> FreezeGroupsAsync(List<Event> nights, int year, CancellationToken ct)
    {
        var done = await _snapshots.ListFrozenSubjectIdsAsync(YearReviewSubject.Group, year, ct);
        var groupIds = nights
            .Select(night => night.GroupId)
            .OfType<string>()
            .Where(groupId => !done.Contains(groupId))
            .Distinct(StringComparer.Ordinal)
            .ToList();

        var frozen = 0;
        foreach (var groupId in groupIds)
        {
            if (await _groups.FindAsync(groupId, ct) is not { } group)
                continue;
            if (await TryFreezeAsync(() => _group.ReadAsync(group, year, ct), "group", groupId))
                frozen++;
        }
        return frozen;
    }

    private async Task<bool> TryFreezeAsync<TReview>(Func<Task<TReview>> read, string subject, string subjectId)
    {
        try
        {
            await read();
            return true;
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Year review of {Subject} {SubjectId} could not be frozen", subject, subjectId);
            return false;
        }
    }
}
