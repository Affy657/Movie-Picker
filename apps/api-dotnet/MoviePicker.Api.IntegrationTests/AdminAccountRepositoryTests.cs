using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Tests.Infrastructure.Persistence;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class AdminAccountRepositoryTests
    : AdminAccountRepositoryContract, IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private static readonly DateTime FarFuture = new(2040, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    private readonly IServiceScope _scope;
    private readonly IMongoDatabase _database;

    public AdminAccountRepositoryTests(MoviePickerApplicationFactory factory)
    {
        _ = factory.CreateClient();
        _scope = factory.Services.CreateScope();
        _database = _scope.ServiceProvider.GetRequiredService<IMongoDatabase>();
        Accounts = _scope.ServiceProvider.GetRequiredService<IAdminAccountRepository>();
    }

    protected override IAdminAccountRepository Accounts { get; }

    private static string NewId() => ObjectId.GenerateNewId().ToString();

    protected override async Task SeedAsync(AdminAccountSeed seed)
    {
        var user = seed.User;
        await _database.GetCollection<UserDocument>("users").InsertOneAsync(UserDocumentMapper.ToDocument(user));
        if (seed.SessionSeenAt is { } sessionSeenAt)
            await _database.GetCollection<AuthSessionDocument>("auth_sessions").InsertManyAsync(
            [
                Session(user.Id, sessionSeenAt.UtcDateTime.AddDays(-3), lastSeenAt: null),
                Session(user.Id, sessionSeenAt.UtcDateTime.AddDays(-2), lastSeenAt: sessionSeenAt.UtcDateTime)
            ]);
        if (seed.DeviceSeenAt is { } deviceSeenAt)
            await _database.GetCollection<KnownDeviceDocument>(MongoKnownDeviceRepository.CollectionName).InsertOneAsync(
                KnownDeviceDocument.From(new KnownDevice
                {
                    UserId = user.Id,
                    TokenHash = NewId(),
                    FirstSeenAt = deviceSeenAt.AddDays(-1),
                    LastSeenAt = deviceSeenAt
                }));
        if (seed.GuestEventTitle is { } title)
            await SeedGuestEventAsync(user, title);
    }

    private static AuthSessionDocument Session(string userId, DateTime createdAt, DateTime? lastSeenAt) => new()
    {
        Id = NewId(),
        UserId = userId,
        CreatedAtUtc = createdAt,
        ExpiresAtUtc = FarFuture,
        LastSeenAtUtc = lastSeenAt
    };

    private async Task SeedGuestEventAsync(User guest, string title)
    {
        var joined = new EventDocument { Id = NewId(), Slug = "admin-accounts-" + NewId(), Title = title, CreatedAt = guest.CreatedAt.UtcDateTime };
        var later = new EventDocument { Id = NewId(), Slug = "admin-accounts-" + NewId(), Title = "Plus tard", CreatedAt = guest.CreatedAt.UtcDateTime };
        await _database.GetCollection<EventDocument>("events").InsertManyAsync([joined, later]);
        await _database.GetCollection<ParticipantDocument>("participants").InsertManyAsync(
        [
            new ParticipantDocument { Id = NewId(), EventId = later.Id, UserId = guest.Id, Pseudo = "p-" + NewId(), CreatedAt = guest.CreatedAt.UtcDateTime.AddHours(1) },
            new ParticipantDocument { Id = NewId(), EventId = joined.Id, UserId = guest.Id, Pseudo = "p-" + NewId(), CreatedAt = guest.CreatedAt.UtcDateTime }
        ]);
    }

    [Fact]
    public void ProductionRepository_IsTheMongoBackedOne() =>
        Assert.IsType<MongoAdminAccountRepository>(Accounts);

    public void Dispose() => _scope.Dispose();
}
