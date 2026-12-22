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

    public MongoAdminUsageRepository(MongoCollectionFactory collections)
    {
        _usageCounts = collections.GetCollectionOutsideTransactions<BsonDocument>(MongoUsageCountRepository.CollectionName);
        _users = collections.GetCollectionOutsideTransactions<BsonDocument>("users");
        _events = collections.GetCollectionOutsideTransactions<BsonDocument>("events");
        _participants = collections.GetCollectionOutsideTransactions<BsonDocument>("participants");
        _ratings = collections.GetCollectionOutsideTransactions<BsonDocument>(MongoMovieRatingRepository.CollectionName);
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

        await Task.WhenAll(counts, accountsTotal, accountsCreated, eventsCreated, eventsFinished, arrivals, ratings, raters);

        var (arrivalCount, arrivingPeople) = await arrivals;
        return new AdminUsageSource
        {
            Counts = await counts,
            AccountsTotal = await accountsTotal,
            AccountsCreated = await accountsCreated,
            EventsCreated = await eventsCreated,
            EventsFinished = await eventsFinished,
            Arrivals = arrivalCount,
            ArrivingPeople = arrivingPeople,
            Ratings = await ratings,
            Raters = await raters
        };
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
