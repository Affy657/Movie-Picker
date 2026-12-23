using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Application.UseCases.UsageCounts;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public sealed class LetterboxdSyncJournal
{
    private readonly IUserRepository _users;
    private readonly IUserNotificationRepository _notifications;
    private readonly LetterboxdLinkedCounter _linkedCounter;
    private readonly IUsageRecorder _usage;

    public LetterboxdSyncJournal(
        IUserRepository users,
        IUserNotificationRepository notifications,
        LetterboxdLinkedCounter linkedCounter,
        IUsageRecorder usage)
    {
        _users = users;
        _notifications = notifications;
        _linkedCounter = linkedCounter;
        _usage = usage;
    }

    public Task StampAsync(
        User user,
        DateTimeOffset at,
        IReadOnlyList<LetterboxdImportTarget> lists,
        Func<LetterboxdImportTarget, string?> errorOf,
        CancellationToken ct)
    {
        var stamped = LetterboxdListStatus.FollowingTheSharedStatus(user);
        foreach (var list in lists)
            stamped[list] = new LetterboxdListSync(at, errorOf(list));
        return _users.SetLetterboxdSyncStatusAsync(
            user.Id,
            at,
            LetterboxdListStatus.SharedErrorAfter(user, stamped),
            stamped,
            ct);
    }

    public async Task RecordAsync(
        User user,
        LetterboxdSyncOutcome outcome,
        IReadOnlyList<LetterboxdImportTarget> requested,
        bool force,
        DateTimeOffset at,
        CancellationToken ct)
    {
        if (outcome.Error is not null)
            await StampAsync(user, at, requested, list => ErrorOf(outcome, list), ct);
        if (!outcome.Succeeded)
            return;

        var pendingChoices = outcome.Lists.SelectMany(list => list.PendingChoices).ToList();
        var keptKeys = KeysOfTheListsNotRead(user, outcome);
        var pendingChoiceKeys = pendingChoices
            .Select(LetterboxdPendingChoiceKey.Of)
            .Concat(keptKeys)
            .Distinct(StringComparer.Ordinal)
            .ToList();
        var pendingCount = pendingChoices.Count + keptKeys.Count;
        await _users.RecordLetterboxdPendingChoicesAsync(user.Id, pendingCount, pendingChoiceKeys, ct);
        await _linkedCounter.RefreshAsync(user.Id, ct);

        if (!force && HasPendingChoiceNotYetReported(user, pendingCount, pendingChoiceKeys)
            && user.NotifiesOn(UserNotificationType.LetterboxdReconciliationPending))
        {
            await _users.RequireAccountAsync(user.Id, ct);
            await _notifications.AddAsync(new UserNotification
            {
                UserId = user.Id,
                Type = UserNotificationType.LetterboxdReconciliationPending,
                IsRead = false,
                CreatedAt = at
            }, ct);
        }

        await _usage.RecordAsync(UsageCount.LetterboxdSynced(force), ct);
    }

    private static string? ErrorOf(LetterboxdSyncOutcome outcome, LetterboxdImportTarget list) =>
        outcome.Lists.Count == 0 ? outcome.Error : outcome.Of(list).Error;

    private static List<string> KeysOfTheListsNotRead(User user, LetterboxdSyncOutcome outcome)
    {
        var read = outcome.Lists
            .Where(list => list.Synced && !list.Incomplete)
            .Select(list => list.Target)
            .ToHashSet();
        var notRead = LetterboxdListStatus.EnabledListsOf(user).Where(list => !read.Contains(list)).ToHashSet();
        return (user.LetterboxdPendingChoiceKeys ?? [])
            .Where(key => notRead.Contains(LetterboxdPendingChoiceKey.TargetOf(key)))
            .ToList();
    }

    private static bool HasPendingChoiceNotYetReported(User user, int pendingCount, List<string> pendingChoiceKeys)
    {
        if (user.LetterboxdPendingChoiceKeys is not { } reported)
            return pendingCount > user.LetterboxdPendingReconciliationCount;

        var alreadyReported = reported.ToHashSet(StringComparer.Ordinal);
        return pendingChoiceKeys.Exists(key => !alreadyReported.Contains(key));
    }
}
