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
