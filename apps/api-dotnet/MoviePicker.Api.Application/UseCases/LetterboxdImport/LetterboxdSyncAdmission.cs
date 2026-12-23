using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public sealed record LetterboxdAdmittedSync(IReadOnlyList<LetterboxdImportTarget> Lists, DateTimeOffset At);

public sealed class LetterboxdSyncAdmission
{
    public const string ForcedSyncQuotaScope = "letterboxd-forced-sync";
    public const int MaxForcedSyncsPerHour = 12;

    public static readonly TimeSpan ForcedMinimumInterval = TimeSpan.FromMinutes(5);

    private static readonly TimeSpan MinimumInterval = TimeSpan.FromDays(1);
    private static readonly TimeSpan RetryIntervalAfterFailure = TimeSpan.FromHours(1);
    private static readonly TimeSpan ForcedSyncQuotaWindow = TimeSpan.FromHours(1);

    private readonly ISharedQuota _quota;
    private readonly LetterboxdSyncJournal _journal;
    private readonly TimeProvider _clock;

    public LetterboxdSyncAdmission(ISharedQuota quota, LetterboxdSyncJournal journal, TimeProvider clock)
    {
        _quota = quota;
        _journal = journal;
        _clock = clock;
    }

    public async Task<LetterboxdAdmittedSync?> AdmitAsync(User user, bool force, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(user.LetterboxdUsername))
        {
            if (!force)
                return null;
            throw Errors.LetterboxdUsernameMissing();
        }

        var now = _clock.GetUtcNow();
        var due = LetterboxdListStatus.EnabledListsOf(user).Where(list => IsDue(user, list, force, now)).ToList();
        if (due.Count == 0)
            return null;

        if (force && !await _quota.TryConsumeAsync(
            ForcedSyncQuotaScope, user.Id, MaxForcedSyncsPerHour, ForcedSyncQuotaWindow, ct))
            return null;

        await _journal.StampAsync(user, now, due, _ => null, ct);
        return new LetterboxdAdmittedSync(due, now);
    }

    private static bool IsDue(User user, LetterboxdImportTarget list, bool force, DateTimeOffset now) =>
        LetterboxdListStatus.Of(user, list) is not { } last || now - last.At >= IntervalFor(last, force);

    private static TimeSpan IntervalFor(LetterboxdListSync last, bool force)
    {
        if (force)
            return ForcedMinimumInterval;
        return last.Error is null ? MinimumInterval : RetryIntervalAfterFailure;
    }
}
