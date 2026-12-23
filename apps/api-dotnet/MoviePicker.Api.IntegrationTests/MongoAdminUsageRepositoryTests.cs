using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class MongoAdminUsageRepositoryTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string SeededMetric = "admin_usage_test";

    private static readonly DateTimeOffset Now = new(2031, 3, 20, 11, 0, 0, TimeSpan.Zero);
    private static readonly AdminUsagePeriod Period = AdminUsagePeriod.LastDays(7, Now);

    private readonly MoviePickerApplicationFactory _factory;

    public MongoAdminUsageRepositoryTests(MoviePickerApplicationFactory factory)
    {
        _factory = factory;
        _ = _factory.CreateClient();
    }

    private static string NewId() => ObjectId.GenerateNewId().ToString();

    private static DateTime InPeriod(int hours) => Period.From.UtcDateTime.AddHours(hours);

    private static DateTime BeforePeriod => Period.From.UtcDateTime.AddMinutes(-1);

    private async Task<AdminUsageSource> ReadAsync()
    {
        using var scope = _factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<IAdminUsageRepository>().ReadAsync(Period, Now);
    }

    private static UserDocument User(DateTime createdAt) => new() { Id = NewId(), Handle = "admin-usage-" + NewId(), CreatedAt = createdAt };

    private static EventDocument Event(string creatorUserId, DateTime createdAt, DateTime startAtUtc, bool withWinner) => new()
    {
        Id = NewId(),
        Slug = "admin-usage-" + NewId(),
        CreatorUserId = creatorUserId,
        CreatedAt = createdAt,
        StartAtUtc = startAtUtc,
        Winners = withWinner ? [new EventWinnerDocument { MovieId = NewId(), PickedAt = startAtUtc }] : null
    };

    private static ParticipantDocument Participant(EventDocument night, string userId, DateTime createdAt) => new()
    {
        Id = NewId(),
        EventId = night.Id,
        UserId = userId,
        Pseudo = "p-" + NewId(),
        CreatedAt = createdAt
    };

    private static MovieRatingDocument Rating(ParticipantDocument participant, DateTime createdAt) => new()
    {
        Id = NewId(),
        EventId = participant.EventId,
        MovieId = NewId(),
        ParticipantId = participant.Id,
        Value = 4,
        CreatedAt = createdAt
    };

    private static AuthSessionDocument Session(UserDocument user, DateTime createdAt, DateTime? lastSeenAt) => new()
    {
        Id = "admin-usage-" + NewId(),
        UserId = user.Id,
        CreatedAtUtc = createdAt,
        LastSeenAtUtc = lastSeenAt,
        ExpiresAtUtc = Now.UtcDateTime.AddDays(30)
    };

    private static KnownDeviceDocument Device(UserDocument user, DateTime lastSeenAt) => new()
    {
        Id = NewId(),
        UserId = user.Id,
        TokenHash = "admin-usage-" + NewId(),
        LastSeenAtUtc = lastSeenAt,
        ExpiresAtUtc = Now.UtcDateTime.AddDays(30)
    };

    private static UsageCountDocument Count(DateOnly day, long count) => new()
    {
        Id = $"{day:yyyy-MM-dd}|{SeededMetric}|{count}",
        Day = day.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture),
        Metric = SeededMetric,
        Variant = "seeded",
        Count = count
    };

    [Fact]
    public void ProductionRepository_IsTheMongoBackedOne()
    {
        using var scope = _factory.Services.CreateScope();
        Assert.IsType<MongoAdminUsageRepository>(scope.ServiceProvider.GetRequiredService<IAdminUsageRepository>());
    }

    [Fact]
    public async Task ReadAsync_CountsWhatHappenedInsideTheParisDaysOfThePeriod()
    {
        var before = await ReadAsync();
        using var scope = _factory.Services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();

        var host = User(InPeriod(1));
        var guest = User(InPeriod(2));
        var friend = User(BeforePeriod);
        await database.GetCollection<UserDocument>("users").InsertManyAsync([host, guest, friend]);

        var held = Event(host.Id, InPeriod(1), InPeriod(30), withWinner: true);
        var comingLater = Event(host.Id, InPeriod(1), Now.UtcDateTime.AddHours(2), withWinner: true);
        var olderWithoutWinner = Event(host.Id, BeforePeriod, InPeriod(20), withWinner: false);
        await database.GetCollection<EventDocument>("events").InsertManyAsync([held, comingLater, olderWithoutWinner]);

        var hostSeat = Participant(held, host.Id, InPeriod(1));
        var guestSeat = Participant(held, guest.Id, InPeriod(3));
        var friendSeat = Participant(held, friend.Id, InPeriod(4));
        var guestAgain = Participant(olderWithoutWinner, guest.Id, InPeriod(5));
        var friendEarlier = Participant(olderWithoutWinner, friend.Id, BeforePeriod);
        await database.GetCollection<ParticipantDocument>("participants")
            .InsertManyAsync([hostSeat, guestSeat, friendSeat, guestAgain, friendEarlier]);

        await database.GetCollection<MovieRatingDocument>("movie_ratings").InsertManyAsync(
            [Rating(guestSeat, InPeriod(40)), Rating(guestAgain, InPeriod(41)), Rating(friendEarlier, BeforePeriod)]);

        await database.GetCollection<UsageCountDocument>("usage_counts").InsertManyAsync(
            [Count(Period.Since, 2), Count(Period.Until, 3), Count(Period.Since.AddDays(-1), 100)]);

        var after = await ReadAsync();

        Assert.Equal(before.AccountsTotal + 3, after.AccountsTotal);
        Assert.Equal(before.AccountsCreated + 2, after.AccountsCreated);
        Assert.Equal(before.EventsCreated + 2, after.EventsCreated);
        Assert.Equal(before.EventsFinished + 1, after.EventsFinished);
        Assert.Equal(before.Arrivals + 3, after.Arrivals);
        Assert.Equal(before.ArrivingPeople + 2, after.ArrivingPeople);
        Assert.Equal(before.Ratings + 2, after.Ratings);
        Assert.Equal(before.Raters + 1, after.Raters);
        Assert.Equal(before.Previous.EventsCreated + 1, after.Previous.EventsCreated);
        Assert.Equal(before.Previous.MembersCreated + 1, after.Previous.MembersCreated);
        Assert.Equal(before.Previous.Arrivals + 1, after.Previous.Arrivals);
        Assert.Equal(before.Previous.Ratings + 1, after.Previous.Ratings);
        Assert.Equal(before.Members.Created + 2, after.Members.Created);
        Assert.Equal(new UsageCountTotal(SeededMetric, "seeded", 5), Assert.Single(after.Counts, row => row.Metric == SeededMetric));
    }

    [Fact]
    public async Task ReadAsync_MembersLeaveTheGuestsOut_AndAreActiveWhenASessionOrADeviceWasSeen()
    {
        var before = await ReadAsync();
        using var scope = _factory.Services.CreateScope();
        var database = scope.ServiceProvider.GetRequiredService<IMongoDatabase>();

        var bySession = User(BeforePeriod);
        var byNewSession = User(BeforePeriod);
        var byDevice = User(BeforePeriod);
        var byBoth = User(InPeriod(1));
        var gone = User(BeforePeriod);
        var guest = User(InPeriod(1));
        guest.GuestExpiresAt = InPeriod(1).AddDays(90);
        await database.GetCollection<UserDocument>("users").InsertManyAsync([bySession, byNewSession, byDevice, byBoth, gone, guest]);
        await database.GetCollection<AuthSessionDocument>("auth_sessions").InsertManyAsync(
        [
            Session(bySession, BeforePeriod.AddDays(-20), InPeriod(5)),
            Session(byNewSession, InPeriod(6), null),
            Session(byBoth, BeforePeriod, InPeriod(7)),
            Session(gone, BeforePeriod.AddDays(-20), BeforePeriod),
            Session(guest, InPeriod(1), InPeriod(2))
        ]);
        await database.GetCollection<KnownDeviceDocument>(MongoKnownDeviceRepository.CollectionName).InsertManyAsync(
            [Device(byDevice, InPeriod(8)), Device(byBoth, InPeriod(9)), Device(gone, BeforePeriod)]);

        var after = await ReadAsync();

        Assert.Equal(before.Members.Active + 4, after.Members.Active);
        Assert.Equal(before.Members.Created + 1, after.Members.Created);
        Assert.Equal(before.AccountsCreated + 2, after.AccountsCreated);
    }
}
