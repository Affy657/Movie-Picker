using System.Globalization;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Admin;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoAdminUsageRepository : IAdminUsageRepository
{
    private const string DayFormat = "yyyy-MM-dd";
    private const string CreatedAt = "createdAt";
    private const string UserId = "userId";
    private const string LastSeenAt = "lastSeenAtUtc";
    private const string Participant = "participant";
    private const string Event = "event";
    private const string People = "people";
    private const string Count = "count";
    private const string Match = "$match";
    private const string Group = "$group";

    private readonly IMongoCollection<BsonDocument> _usageCounts;
    private readonly IMongoCollection<BsonDocument> _users;
    private readonly IMongoCollection<BsonDocument> _events;
    private readonly IMongoCollection<BsonDocument> _participants;
    private readonly IMongoCollection<BsonDocument> _ratings;
    private readonly IMongoCollection<BsonDocument> _sessions;
    private readonly IMongoCollection<BsonDocument> _devices;

    public MongoAdminUsageRepository(MongoCollectionFactory collections)
    {
        _usageCounts = collections.GetCollectionOutsideTransactions<BsonDocument>(MongoUsageCountRepository.CollectionName);
        _users = collections.GetCollectionOutsideTransactions<BsonDocument>("users");
        _events = collections.GetCollectionOutsideTransactions<BsonDocument>("events");
        _participants = collections.GetCollectionOutsideTransactions<BsonDocument>("participants");
        _ratings = collections.GetCollectionOutsideTransactions<BsonDocument>(MongoMovieRatingRepository.CollectionName);
        _sessions = collections.GetCollectionOutsideTransactions<BsonDocument>("auth_sessions");
        _devices = collections.GetCollectionOutsideTransactions<BsonDocument>(MongoKnownDeviceRepository.CollectionName);
    }

    public async Task<AdminUsageSource> ReadAsync(AdminUsagePeriod period, DateTimeOffset now, CancellationToken ct = default)
    {
        var inPeriod = InRange(period.From, period.To);
        var heldUntil = now < period.To ? now : period.To;

        var counts = ReadCountsAsync(period, ct);
        var accountsTotal = _users.CountDocumentsAsync(FilterDefinition<BsonDocument>.Empty, cancellationToken: ct);
        var accountsCreated = _users.CountDocumentsAsync(new BsonDocument(CreatedAt, inPeriod), cancellationToken: ct);
        var eventsCreated = _events.CountDocumentsAsync(new BsonDocument(CreatedAt, inPeriod), cancellationToken: ct);
        var eventsFinished = _events.CountDocumentsAsync(
            new BsonDocument { { "startAtUtc", InRange(period.From, heldUntil) }, { "winners.0", new BsonDocument("$exists", true) } },
            cancellationToken: ct);
        var arrivals = ReadArrivalsAsync(inPeriod, ct);
        var ratings = _ratings.CountDocumentsAsync(new BsonDocument(CreatedAt, inPeriod), cancellationToken: ct);
        var raters = ReadRatersAsync(inPeriod, ct);

        var members = ReadMembersAsync(period, ct);
        var previous = ReadPreviousAsync(period.Before(now), ct);

        await Task.WhenAll(counts, accountsTotal, accountsCreated, eventsCreated, eventsFinished, arrivals, ratings, raters, members, previous);

        var (arrivalCount, arrivingPeople) = await arrivals;
        return new AdminUsageSource
        {
            Counts = await counts,
            AccountsTotal = await accountsTotal,
            AccountsCreated = await accountsCreated,
            Members = await members,
            Previous = await previous,
            EventsCreated = await eventsCreated,
            EventsFinished = await eventsFinished,
            Arrivals = arrivalCount,
            ArrivingPeople = arrivingPeople,
            Ratings = await ratings,
            Raters = await raters
        };
    }

    private async Task<AdminUsageMembers> ReadMembersAsync(AdminUsagePeriod period, CancellationToken ct)
    {
        var active = CountActiveMembersAsync(period.From, ct);
        var created = CountMembersCreatedAsync(InRange(period.From, period.To), ct);
        await Task.WhenAll(active, created);
        return new AdminUsageMembers(await active, await created);
    }

    private async Task<AdminUsagePrevious> ReadPreviousAsync((DateTimeOffset From, DateTimeOffset To) before, CancellationToken ct)
    {
        var inRange = InRange(before.From, before.To);
        var members = CountMembersCreatedAsync(inRange, ct);
        var events = _events.CountDocumentsAsync(new BsonDocument(CreatedAt, inRange), cancellationToken: ct);
        var arrivals = ReadArrivalsAsync(inRange, ct);
        var ratings = _ratings.CountDocumentsAsync(new BsonDocument(CreatedAt, inRange), cancellationToken: ct);
        await Task.WhenAll(members, events, arrivals, ratings);
        return new AdminUsagePrevious(await members, await events, (await arrivals).Arrivals, await ratings);
    }

    private Task<long> CountMembersCreatedAsync(BsonDocument inRange, CancellationToken ct) =>
        _users.CountDocumentsAsync(
            new BsonDocument { { CreatedAt, inRange }, { UserDocument.GuestExpiresAtElement, BsonNull.Value } },
            cancellationToken: ct);

    private async Task<long> CountActiveMembersAsync(DateTimeOffset since, CancellationToken ct)
    {
        var seenSince = new BsonDocument("$gte", since.UtcDateTime);
        var seenBySession = ReadUserIdsAsync(
            _sessions,
            new BsonDocument("$or", new BsonArray
            {
                new BsonDocument(LastSeenAt, seenSince),
                new BsonDocument { { LastSeenAt, BsonNull.Value }, { "createdAtUtc", seenSince } }
            }),
            ct);
        var seenByDevice = ReadUserIdsAsync(_devices, new BsonDocument(LastSeenAt, seenSince), ct);
        await Task.WhenAll(seenBySession, seenByDevice);

        var ids = (await seenBySession)
            .Union(await seenByDevice, StringComparer.Ordinal)
            .Where(id => ObjectId.TryParse(id, out _))
            .Select(id => (BsonValue)ObjectId.Parse(id));
        return await _users.CountDocumentsAsync(
            new BsonDocument
            {
                { "_id", new BsonDocument("$in", new BsonArray(ids)) },
                { UserDocument.GuestExpiresAtElement, BsonNull.Value }
            },
            cancellationToken: ct);
    }

    private static async Task<IReadOnlyList<string>> ReadUserIdsAsync(IMongoCollection<BsonDocument> source, BsonDocument filter, CancellationToken ct)
    {
        using var cursor = await source.DistinctAsync<string>(UserId, filter, cancellationToken: ct);
        return await cursor.ToListAsync(ct);
    }

    private async Task<IReadOnlyList<UsageCountTotal>> ReadCountsAsync(AdminUsagePeriod period, CancellationToken ct)
    {
        var pipeline = new[]
        {
            new BsonDocument(Match, new BsonDocument("day", new BsonDocument
            {
                { "$gte", period.Since.ToString(DayFormat, CultureInfo.InvariantCulture) },
                { "$lte", period.Until.ToString(DayFormat, CultureInfo.InvariantCulture) }
            })),
            new BsonDocument(Group, new BsonDocument
            {
                { "_id", new BsonDocument { { "metric", "$metric" }, { "variant", "$variant" } } },
                { Count, new BsonDocument("$sum", new BsonDocument("$toLong", "$count")) }
            })
        };
        using var cursor = await _usageCounts.AggregateAsync<BsonDocument>(pipeline, cancellationToken: ct);
        var rows = await cursor.ToListAsync(ct);
        return rows
            .Select(row => new UsageCountTotal(
                row["_id"]["metric"].AsString,
                row["_id"]["variant"].AsString,
                row[Count].ToInt64()))
            .ToList();
    }

    private async Task<(long Arrivals, long People)> ReadArrivalsAsync(BsonDocument inPeriod, CancellationToken ct)
    {
        var pipeline = new[]
        {
            new BsonDocument(Match, new BsonDocument(CreatedAt, inPeriod)),
            Lookup("events", "eventId", Event),
            new BsonDocument("$unwind", "$" + Event),
            new BsonDocument(Match, new BsonDocument("$expr",
                new BsonDocument("$ne", new BsonArray { "$" + UserId, "$" + Event + ".creatorUserId" }))),
            new BsonDocument(Group, new BsonDocument
            {
                { "_id", BsonNull.Value },
                { Count, new BsonDocument("$sum", 1) },
                { People, new BsonDocument("$addToSet", "$" + UserId) }
            }),
            new BsonDocument("$project", new BsonDocument
            {
                { "_id", 0 },
                { Count, 1 },
                { People, new BsonDocument("$size", "$" + People) }
            })
        };
        using var cursor = await _participants.AggregateAsync<BsonDocument>(pipeline, cancellationToken: ct);
        var row = await cursor.FirstOrDefaultAsync(ct);
        return row is null ? (0, 0) : (row[Count].ToInt64(), row[People].ToInt64());
    }

    private async Task<long> ReadRatersAsync(BsonDocument inPeriod, CancellationToken ct)
    {
        var pipeline = new[]
        {
            new BsonDocument(Match, new BsonDocument(CreatedAt, inPeriod)),
            Lookup("participants", "participantId", Participant),
            new BsonDocument("$unwind", "$" + Participant),
            new BsonDocument(Group, new BsonDocument("_id", "$" + Participant + "." + UserId)),
            new BsonDocument("$count", People)
        };
        using var cursor = await _ratings.AggregateAsync<BsonDocument>(pipeline, cancellationToken: ct);
        var row = await cursor.FirstOrDefaultAsync(ct);
        return row is null ? 0 : row[People].ToInt64();
    }

    private static BsonDocument Lookup(string from, string localField, string alias) =>
        new("$lookup", new BsonDocument
        {
            { "from", from },
            { "localField", localField },
            { "foreignField", "_id" },
            { "as", alias }
        });

    private static BsonDocument InRange(DateTimeOffset from, DateTimeOffset to) =>
        new() { { "$gte", from.UtcDateTime }, { "$lt", to.UtcDateTime } };
}
