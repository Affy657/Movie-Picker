using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence;

public abstract class NotificationOutboxContract
{
    private static readonly DateTimeOffset NeverDueDuringTheTests = new(2100, 1, 1, 0, 0, 0, TimeSpan.Zero);
    private static readonly TimeSpan Lease = TimeSpan.FromMinutes(2);

    protected abstract INotificationOutboxRepository Outbox { get; }

    private static string NewEventId() => Guid.NewGuid().ToString("N")[..24];

    private static QueuedNotification Queued(string eventId, DateTimeOffset availableAt, IReadOnlyList<string>? recipients = null) => new()
    {
        EventId = eventId,
        RecipientUserIds = recipients,
        ExceptUserId = recipients is null ? "host" : null,
        Inbox = new UserNotification
        {
            Type = UserNotificationType.MovieAdded,
            EventId = eventId,
            EventSlug = "soiree-horreur",
            EventTitle = "Soirée horreur",
            MovieTitle = "Alien",
            ActorHandle = "lea",
            ActorDisplayName = "Léa Moreau"
        },
        Push = new PushMessage("Nouveau film", "Léa Moreau propose Alien", "movie-added", "/e/soiree-horreur", TimeSpan.FromHours(6)),
        CreatedAt = availableAt - Lease,
        AvailableAt = availableAt
    };

    private async Task ClaimAllDueAsync(DateTimeOffset now)
    {
        while (await Outbox.ClaimNextDueAsync(now, Lease) is { } claimed)
            await Outbox.DeleteAsync(claimed.Id);
    }

    [Fact]
    public async Task AddAsync_KeepsWhatTheDeliveryNeeds()
    {
        var eventId = NewEventId();

        var added = await Outbox.AddAsync(Queued(eventId, NeverDueDuringTheTests));
        var reloaded = await Outbox.GetAsync(added.Id);

        Assert.False(string.IsNullOrEmpty(added.Id));
        Assert.NotNull(reloaded);
        Assert.Equal(eventId, reloaded.EventId);
        Assert.True(reloaded.GoesToTheParticipants);
        Assert.Equal("host", reloaded.ExceptUserId);
        Assert.Empty(reloaded.DeliveredUserIds);
        Assert.Equal(0, reloaded.Attempts);
        Assert.Equal(NeverDueDuringTheTests, reloaded.AvailableAt);
        Assert.Equal(NeverDueDuringTheTests - Lease, reloaded.CreatedAt);
        Assert.Equal(UserNotificationType.MovieAdded, reloaded.Inbox.Type);
        Assert.Equal("Alien", reloaded.Inbox.MovieTitle);
        Assert.Equal("soiree-horreur", reloaded.Inbox.EventSlug);
        Assert.Equal("Léa Moreau", reloaded.Inbox.ActorDisplayName);
        Assert.Equal(new PushMessage("Nouveau film", "Léa Moreau propose Alien", "movie-added", "/e/soiree-horreur", TimeSpan.FromHours(6)), reloaded.Push);
    }

    [Fact]
    public async Task AddAsync_KeepsAnExplicitListOfRecipients()
    {
        var added = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests, ["u1", "u2"]));

        var reloaded = await Outbox.GetAsync(added.Id);

        Assert.NotNull(reloaded);
        Assert.False(reloaded.GoesToTheParticipants);
        Assert.Equal(["u1", "u2"], reloaded.RecipientUserIds);
        Assert.Null(reloaded.ExceptUserId);
    }

    [Fact]
    public async Task ClaimNextDueAsync_TakesTheOldestDueEntryAndLeasesIt()
    {
        var now = new DateTimeOffset(2001, 6, 1, 12, 0, 0, TimeSpan.Zero);
        await ClaimAllDueAsync(now);
        var older = await Outbox.AddAsync(Queued(NewEventId(), now.AddMinutes(-10)));
        var newer = await Outbox.AddAsync(Queued(NewEventId(), now.AddMinutes(-1)));
        var later = await Outbox.AddAsync(Queued(NewEventId(), now.AddMinutes(5)));
        try
        {
            var first = await Outbox.ClaimNextDueAsync(now, Lease);
            var second = await Outbox.ClaimNextDueAsync(now, Lease);
            var third = await Outbox.ClaimNextDueAsync(now, Lease);

            Assert.Equal(older.Id, first?.Id);
            Assert.Equal(1, first?.Attempts);
            Assert.Equal(now + Lease, first?.AvailableAt);
            Assert.Equal(newer.Id, second?.Id);
            Assert.Null(third);
            Assert.Equal(now + Lease, (await Outbox.GetAsync(older.Id))?.AvailableAt);
        }
        finally
        {
            await Outbox.DeleteAsync(older.Id);
            await Outbox.DeleteAsync(newer.Id);
            await Outbox.DeleteAsync(later.Id);
        }
    }

    [Fact]
    public async Task PostponeAsync_HidesTheEntryUntilTheGivenTime()
    {
        var now = new DateTimeOffset(2002, 6, 1, 12, 0, 0, TimeSpan.Zero);
        await ClaimAllDueAsync(now);
        var queued = await Outbox.AddAsync(Queued(NewEventId(), now.AddMinutes(-1)));
        try
        {
            await Outbox.PostponeAsync(queued.Id, now.AddMinutes(8));

            Assert.Null(await Outbox.ClaimNextDueAsync(now.AddMinutes(7), Lease));
            Assert.Equal(queued.Id, (await Outbox.ClaimNextDueAsync(now.AddMinutes(8), Lease))?.Id);
        }
        finally
        {
            await Outbox.DeleteAsync(queued.Id);
        }
    }

    [Fact]
    public async Task PostponeAsync_RemembersWhyTheLastAttemptFailed()
    {
        var queued = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests));
        try
        {
            await Outbox.PostponeAsync(queued.Id, NeverDueDuringTheTests, "timeout");

            Assert.Equal("timeout", (await Outbox.GetAsync(queued.Id))?.LastError);
        }
        finally
        {
            await Outbox.DeleteAsync(queued.Id);
        }
    }

    [Fact]
    public async Task MarkFailedAsync_SetsTheEntryAsideFromThePass()
    {
        var now = new DateTimeOffset(2003, 6, 1, 12, 0, 0, TimeSpan.Zero);
        await ClaimAllDueAsync(now);
        var queued = await Outbox.AddAsync(Queued(NewEventId(), now.AddMinutes(-1)));
        try
        {
            await Outbox.PostponeAsync(queued.Id, now.AddMinutes(-1), "unreachable");

            await Outbox.MarkFailedAsync(queued.Id, now, 6);

            Assert.Null(await Outbox.ClaimNextDueAsync(now.AddDays(1), Lease));
            var failed = await Outbox.GetAsync(queued.Id);
            Assert.NotNull(failed);
            Assert.True(failed.HasFailed);
            Assert.Equal((now, 6, "unreachable"), (failed.FailedAt, failed.Attempts, failed.LastError));
        }
        finally
        {
            await Outbox.DeleteAsync(queued.Id);
        }
    }

    [Fact]
    public async Task MarkFailedAsync_PushesTheEntryPastEveryDueDate()
    {
        var queued = await Outbox.AddAsync(Queued(NewEventId(), new DateTimeOffset(2003, 7, 1, 12, 0, 0, TimeSpan.Zero)));
        try
        {
            await Outbox.MarkFailedAsync(queued.Id, NeverDueDuringTheTests, 6);

            Assert.Equal(QueuedNotification.NeverDue, (await Outbox.GetAsync(queued.Id))?.AvailableAt);
        }
        finally
        {
            await Outbox.DeleteAsync(queued.Id);
        }
    }

    [Fact]
    public async Task RecordLastErrorAsync_NamesWhyAnEntryStillWaits_WithoutMovingIt()
    {
        var queued = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests));
        try
        {
            await Outbox.RecordLastErrorAsync(queued.Id, "unreachable");

            var reloaded = await Outbox.GetAsync(queued.Id);
            Assert.Equal(("unreachable", NeverDueDuringTheTests, 0), (reloaded?.LastError, reloaded?.AvailableAt, reloaded?.Attempts));
        }
        finally
        {
            await Outbox.DeleteAsync(queued.Id);
        }
    }

    [Fact]
    public async Task ListFailedAsync_ListsOnlyTheFailedEntries_LastFailedFirst()
    {
        var failedAt = new DateTimeOffset(2004, 6, 1, 12, 0, 0, TimeSpan.Zero);
        var older = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests));
        var newer = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests));
        var pending = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests));
        try
        {
            await Outbox.MarkFailedAsync(older.Id, failedAt, 6);
            await Outbox.MarkFailedAsync(newer.Id, failedAt.AddMinutes(1), 6);

            var listed = await Outbox.ListFailedAsync(1000);
            var ours = listed.Select(entry => entry.Id).Where(id => id == older.Id || id == newer.Id || id == pending.Id);

            Assert.Equal([newer.Id, older.Id], ours);
            Assert.Single(await Outbox.ListFailedAsync(1));
        }
        finally
        {
            await Outbox.DeleteAsync(older.Id);
            await Outbox.DeleteAsync(newer.Id);
            await Outbox.DeleteAsync(pending.Id);
        }
    }

    [Fact]
    public async Task RequeueFailedAsync_PutsAFailedEntryBackAsIfJustQueued_KeepingWhoItReached()
    {
        var now = new DateTimeOffset(2005, 6, 1, 12, 0, 0, TimeSpan.Zero);
        var queued = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests, ["u1", "u2"]));
        try
        {
            await Outbox.MarkDeliveredAsync(queued.Id, ["u1"]);
            await Outbox.PostponeAsync(queued.Id, NeverDueDuringTheTests, "timeout");
            await Outbox.MarkFailedAsync(queued.Id, now.AddDays(-1), 6);

            var requeued = await Outbox.RequeueFailedAsync(queued.Id, now, now + Lease);
            var again = await Outbox.RequeueFailedAsync(queued.Id, now, now + Lease);

            Assert.NotNull(requeued);
            Assert.Equal(
                (false, (DateTimeOffset?)null, (string?)null, 0, now, now + Lease),
                (requeued.HasFailed, requeued.FailedAt, requeued.LastError, requeued.Attempts, requeued.CreatedAt, requeued.AvailableAt));
            Assert.Equal(["u1"], requeued.DeliveredUserIds);
            Assert.Null(again);
            Assert.False((await Outbox.GetAsync(queued.Id))?.HasFailed);
        }
        finally
        {
            await Outbox.DeleteAsync(queued.Id);
        }
    }

    [Fact]
    public async Task DeleteFailedAsync_LeavesAnEntryThatHasNotFailed()
    {
        var pending = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests));
        var failed = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests));
        try
        {
            await Outbox.MarkFailedAsync(failed.Id, NeverDueDuringTheTests, 6);

            Assert.False(await Outbox.DeleteFailedAsync(pending.Id));
            Assert.True(await Outbox.DeleteFailedAsync(failed.Id));
            Assert.NotNull(await Outbox.GetAsync(pending.Id));
            Assert.Null(await Outbox.GetAsync(failed.Id));
        }
        finally
        {
            await Outbox.DeleteAsync(pending.Id);
        }
    }

    [Fact]
    public async Task MarkDeliveredAsync_RemembersEachRecipientOnce()
    {
        var queued = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests));

        await Outbox.MarkDeliveredAsync(queued.Id, ["u1", "u2"]);
        await Outbox.MarkDeliveredAsync(queued.Id, ["u2", "u3"]);

        var reloaded = await Outbox.GetAsync(queued.Id);
        Assert.Equal(["u1", "u2", "u3"], reloaded?.DeliveredUserIds.Order());
    }

    [Fact]
    public async Task DeleteAsync_RemovesTheEntry()
    {
        var queued = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests));

        await Outbox.DeleteAsync(queued.Id);

        Assert.Null(await Outbox.GetAsync(queued.Id));
    }

    [Fact]
    public async Task DeleteByEventIdAsync_RemovesOnlyTheEntriesOfThatNight()
    {
        var eventId = NewEventId();
        var first = await Outbox.AddAsync(Queued(eventId, NeverDueDuringTheTests));
        var second = await Outbox.AddAsync(Queued(eventId, NeverDueDuringTheTests, ["u1"]));
        var other = await Outbox.AddAsync(Queued(NewEventId(), NeverDueDuringTheTests));

        var removed = await Outbox.DeleteByEventIdAsync(eventId);

        Assert.Equal(2, removed);
        Assert.Null(await Outbox.GetAsync(first.Id));
        Assert.Null(await Outbox.GetAsync(second.Id));
        Assert.NotNull(await Outbox.GetAsync(other.Id));
    }
}
