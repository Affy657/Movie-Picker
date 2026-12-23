using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.GuestAccess;
using MoviePicker.Api.Application.UseCases.SearchUsers;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoAdminAccountRepository : IAdminAccountRepository
{
    private const string IdField = "_id";
    private const string CreatedAtField = "createdAt";
    private const string EmailField = UserDocument.EmailElement;
    private const string HandleField = "handle";
    private const string DisplayNameField = "displayName";
    private const string GuestExpiresAtField = UserDocument.GuestExpiresAtElement;
    private const string LastSeenAtField = "lastSeenAt";
    private const string SuspensionField = "suspension";
    private const string SuspendedAtField = "suspendedAt";
    private const string LastSeenAtUtc = "lastSeenAtUtc";
    private const string UserId = "userId";
    private const string UserIdVariable = "$$userId";
    private const string SeenBySession = "seenBySession";
    private const string SeenByDevice = "seenByDevice";
    private const string At = "at";
    private const string Match = "$match";
    private const string Expr = "$expr";
    private const string Lookup = "$lookup";
    private const string IfNull = "$ifNull";
    private const string First = "$first";
    private const string Lt = "$lt";
    private const string Or = "$or";
    private const string Ne = "$ne";
    private const string Eq = "$eq";
    private const int Descending = -1;

    private readonly IMongoCollection<BsonDocument> _users;
    private readonly UserEmailSealing _emails;

    public MongoAdminAccountRepository(MongoCollectionFactory collections, UserEmailSealing emails)
    {
        _users = collections.GetCollectionOutsideTransactions<BsonDocument>("users");
        _emails = emails;
    }

    public async Task<AdminAccountPage> ListAsync(AdminAccountQuery query, CancellationToken ct = default)
    {
        var scope = await ScopeOfAsync(query, ct);
        var all = _users.CountDocumentsAsync(scope, cancellationToken: ct);
        var guests = _users.CountDocumentsAsync(AllOf(scope, KindFilter(AdminAccountKind.Guests)), cancellationToken: ct);
        var suspended = _users.CountDocumentsAsync(AllOf(scope, KindFilter(AdminAccountKind.Suspended)), cancellationToken: ct);
        var page = ReadPageAsync(query, AllOf(scope, KindFilter(query.Kind)), ct);

        await Task.WhenAll(all, guests, suspended, page);

        return new AdminAccountPage(await page, await all, await guests, await suspended);
    }

    private async Task<IReadOnlyList<AdminAccountSummary>> ReadPageAsync(AdminAccountQuery query, BsonDocument filter, CancellationToken ct)
    {
        var stages = query.Sort == AdminAccountSort.LastSeen
            ? LastSeenFirstStages(filter, query)
            : NewestFirstStages(filter, query);
        stages.Add(Projection());

        var pipeline = PipelineDefinition<BsonDocument, AccountRow>.Create(stages);
        using var cursor = await _users.AggregateAsync(pipeline, cancellationToken: ct);
        var rows = await cursor.ToListAsync(ct);
        var addresses = rows.ConvertAll(row => new UserDocument { Id = row.Id, Email = row.Email, EmailSealed = row.EmailSealed });
        await _emails.OpenAsync(addresses, ct);
        return rows.Zip(addresses, (row, address) => row.ToSummary(address.Email)).ToList();
    }

    private static List<BsonDocument> LastSeenFirstStages(BsonDocument filter, AdminAccountQuery query) =>
    [
        new(Match, filter),
        .. LastSeenStages(),
        new(Match, LastSeenKeyset(query.After)),
        .. PageOf(LastSeenAtField, query.Limit)
    ];

    private static List<BsonDocument> NewestFirstStages(BsonDocument filter, AdminAccountQuery query) =>
    [
        new(Match, AllOf(filter, CreatedKeyset(query.After))),
        .. PageOf(CreatedAtField, query.Limit),
        .. LastSeenStages()
    ];

    private async Task<BsonDocument> ScopeOfAsync(AdminAccountQuery query, CancellationToken ct)
    {
        var clauses = new List<BsonDocument>();
        if (query.CreatedSince is { } since)
            clauses.Add(new BsonDocument(CreatedAtField, new BsonDocument("$gte", since.UtcDateTime)));
        if (query.Search?.Email is { } email)
            clauses.Add(await _emails.AddressFilterAsync(email, ct));
        if (query.Search?.Text is { } text)
        {
            var pattern = new BsonRegularExpression(UserSearchPolicy.ToRegexPattern(text), "i");
            clauses.Add(new BsonDocument(Or, new BsonArray
            {
                new BsonDocument(HandleField, pattern),
                new BsonDocument(DisplayNameField, pattern)
            }));
        }
        return AllOf([.. clauses]);
    }

    private static BsonDocument KindFilter(AdminAccountKind kind) => kind switch
    {
        AdminAccountKind.Guests => new BsonDocument(GuestExpiresAtField, new BsonDocument(Ne, BsonNull.Value)),
        AdminAccountKind.Members => new BsonDocument(GuestExpiresAtField, BsonNull.Value),
        AdminAccountKind.Suspended => new BsonDocument(SuspensionField, new BsonDocument(Ne, BsonNull.Value)),
        _ => []
    };

    private static BsonDocument CreatedKeyset(AdminAccountCursor? after)
    {
        if (after?.At is not { } at)
            return [];
        return new BsonDocument(Or, new BsonArray
        {
            new BsonDocument(CreatedAtField, new BsonDocument(Lt, at.UtcDateTime)),
            new BsonDocument { { CreatedAtField, at.UtcDateTime }, { IdField, new BsonDocument(Lt, ObjectId.Parse(after.Id)) } }
        });
    }

    private static BsonDocument LastSeenKeyset(AdminAccountCursor? after)
    {
        if (after is null)
            return [];
        var sameMomentBefore = new BsonDocument
        {
            { LastSeenAtField, after.At is { } moment ? moment.UtcDateTime : BsonNull.Value },
            { IdField, new BsonDocument(Lt, ObjectId.Parse(after.Id)) }
        };
        if (after.At is not { } at)
            return sameMomentBefore;
        return new BsonDocument(Or, new BsonArray
        {
            new BsonDocument(LastSeenAtField, new BsonDocument(Lt, at.UtcDateTime)),
            sameMomentBefore,
            new BsonDocument(LastSeenAtField, BsonNull.Value)
        });
    }

    private static IEnumerable<BsonDocument> PageOf(string sortField, int limit) =>
    [
        new BsonDocument("$sort", new BsonDocument { { sortField, Descending }, { IdField, Descending } }),
        new BsonDocument("$limit", limit)
    ];

    private static IEnumerable<BsonDocument> LastSeenStages() =>
    [
        LatestOf("auth_sessions", new BsonDocument(IfNull, new BsonArray { "$" + LastSeenAtUtc, "$createdAtUtc" }), SeenBySession),
        LatestOf(MongoKnownDeviceRepository.CollectionName, "$" + LastSeenAtUtc, SeenByDevice),
        new BsonDocument("$addFields", new BsonDocument(LastSeenAtField, new BsonDocument("$max", new BsonArray
        {
            new BsonDocument(First, "$" + SeenBySession + "." + At),
            new BsonDocument(First, "$" + SeenByDevice + "." + At),
            new BsonDocument("$subtract", new BsonArray
            {
                "$" + GuestExpiresAtField,
                new BsonInt64((long)GuestAccount.Retention.TotalMilliseconds)
            })
        })))
    ];

    private static BsonDocument LatestOf(string collection, BsonValue moment, string alias) =>
        new(Lookup, new BsonDocument
        {
            { "from", collection },
            { "let", new BsonDocument(UserId, new BsonDocument("$toString", "$" + IdField)) },
            {
                "pipeline", new BsonArray
                {
                    new BsonDocument(Match, new BsonDocument(Expr, new BsonDocument(Eq, new BsonArray { "$" + UserId, UserIdVariable }))),
                    new BsonDocument("$group", new BsonDocument { { IdField, BsonNull.Value }, { At, new BsonDocument("$max", moment) } })
                }
            },
            { "as", alias }
        });

    private static BsonDocument Projection() =>
        new("$project", new BsonDocument
        {
            { HandleField, 1 },
            { DisplayNameField, 1 },
            { EmailField, 1 },
            { UserDocument.EmailSealedElement, 1 },
            { "emailVerifiedAt", 1 },
            {
                "hasPassword", new BsonDocument("$gt", new BsonArray
                {
                    new BsonDocument("$strLenCP", new BsonDocument(IfNull, new BsonArray { "$passwordHash", string.Empty })),
                    0
                })
            },
            {
                "hasPasskey", new BsonDocument("$gt", new BsonArray
                {
                    new BsonDocument("$size", new BsonDocument(IfNull, new BsonArray { "$passkeys", new BsonArray() })),
                    0
                })
            },
            { "identityProviders", new BsonDocument(IfNull, new BsonArray { "$identities.provider", new BsonArray() }) },
            { GuestExpiresAtField, 1 },
            { CreatedAtField, 1 },
            { LastSeenAtField, 1 },
            { SuspendedAtField, "$" + SuspensionField + ".since" },
            { "avatarId", 1 },
            { "avatarPhoto", 1 },
            { "avatarFrame", 1 }
        });

    private static BsonDocument AllOf(params BsonDocument[] clauses)
    {
        var present = clauses.Where(clause => clause.ElementCount > 0).ToList();
        return present.Count switch
        {
            0 => [],
            1 => present[0],
            _ => new BsonDocument("$and", new BsonArray(present))
        };
    }

    [BsonIgnoreExtraElements]
    private sealed class AccountRow
    {
        [BsonId]
        [BsonRepresentation(BsonType.ObjectId)]
        public string Id { get; set; } = string.Empty;

        [BsonElement(HandleField)]
        public string? Handle { get; set; }

        [BsonElement(DisplayNameField)]
        public string? DisplayName { get; set; }

        [BsonElement(EmailField)]
        public string? Email { get; set; }

        [BsonElement(UserDocument.EmailSealedElement)]
        public byte[]? EmailSealed { get; set; }

        [BsonElement("emailVerifiedAt")]
        public DateTime? EmailVerifiedAt { get; set; }

        [BsonElement("hasPassword")]
        public bool HasPassword { get; set; }

        [BsonElement("hasPasskey")]
        public bool HasPasskey { get; set; }

        [BsonElement("identityProviders")]
        public List<string> IdentityProviders { get; set; } = [];

        [BsonElement(GuestExpiresAtField)]
        public DateTime? GuestExpiresAt { get; set; }

        [BsonElement(CreatedAtField)]
        public DateTime CreatedAt { get; set; }

        [BsonElement(LastSeenAtField)]
        public DateTime? LastSeenAt { get; set; }

        [BsonElement(SuspendedAtField)]
        public DateTime? SuspendedAt { get; set; }

        [BsonElement("avatarId")]
        public string? AvatarId { get; set; }

        [BsonElement("avatarPhoto")]
        public AvatarPhotoDocument? AvatarPhoto { get; set; }

        [BsonElement("avatarFrame")]
        public string? AvatarFrame { get; set; }

        public AdminAccountSummary ToSummary(string? email) => new()
        {
            Id = Id,
            Handle = Handle,
            DisplayName = DisplayName ?? string.Empty,
            Email = email,
            EmailVerified = EmailVerifiedAt is not null,
            HasPassword = HasPassword,
            HasPasskey = HasPasskey,
            IdentityProviders = IdentityProviders,
            GuestExpiresAt = AsUtc(GuestExpiresAt),
            CreatedAt = AsUtc(CreatedAt),
            LastSeenAt = AsUtc(LastSeenAt),
            SuspendedAt = AsUtc(SuspendedAt),
            AvatarId = Domain.Entities.AvatarPhoto.DisplayedAvatarIdOf(
                AvatarId ?? string.Empty,
                UserDocumentMapper.ToAvatarPhotoDomain(AvatarPhoto)),
            AvatarFrame = UserDocumentMapper.ParseAvatarFrame(AvatarFrame)
        };

        private static DateTimeOffset AsUtc(DateTime value) => new(DateTime.SpecifyKind(value, DateTimeKind.Utc));

        private static DateTimeOffset? AsUtc(DateTime? value) => value is { } moment ? AsUtc(moment) : null;
    }
}
