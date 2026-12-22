using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

public sealed class MongoAssistantAuthorizationRepository(MongoCollectionFactory collections) : IAssistantAuthorizationRepository
{
    public const string CollectionName = "assistant_authorization_requests";

    private readonly TransactionalCollection<AssistantAuthorizationRequestDocument> _collection =
        collections.GetCollection<AssistantAuthorizationRequestDocument>(CollectionName);

    public async Task<AssistantAuthorizationRequest> AddAsync(AssistantAuthorizationRequest request, CancellationToken ct = default)
    {
        var doc = ToDocument(request);
        doc.Id = ObjectId.GenerateNewId().ToString();
        await _collection.InsertOneAsync(doc, cancellationToken: ct);
        return ToDomain(doc);
    }

    public async Task<AssistantAuthorizationRequest?> GetAsync(string id, CancellationToken ct = default)
    {
        if (!ObjectId.TryParse(id, out _))
            return null;
        var doc = await _collection.Find(d => d.Id == id).FirstOrDefaultAsync(ct);
        return doc is null ? null : ToDomain(doc);
    }

    public async Task<bool> DecideAsync(AssistantAuthorizationRequest decided, CancellationToken ct = default)
    {
        var doc = ToDocument(decided);
        var result = await _collection.UpdateOneAsync(
            d => d.Id == decided.Id && d.DecidedAt == null,
            Builders<AssistantAuthorizationRequestDocument>.Update
                .Set(d => d.DecidedAt, doc.DecidedAt)
                .Set(d => d.UserId, doc.UserId)
                .Set(d => d.GrantedScopes, doc.GrantedScopes)
                .Set(d => d.CodeHash, doc.CodeHash)
                .Set(d => d.CodeExpiresAt, doc.CodeExpiresAt),
            cancellationToken: ct);
        return result.ModifiedCount == 1;
    }

    public async Task<AssistantCodeRedemption?> RedeemCodeAsync(string codeHash, DateTimeOffset now, CancellationToken ct = default)
    {
        var redeemed = await _collection.FindOneAndUpdateAsync(
            Builders<AssistantAuthorizationRequestDocument>.Filter.Where(d => d.CodeHash == codeHash && d.CodeRedeemedAt == null),
            Builders<AssistantAuthorizationRequestDocument>.Update.Set(d => d.CodeRedeemedAt, now.UtcDateTime),
            new FindOneAndUpdateOptions<AssistantAuthorizationRequestDocument> { ReturnDocument = ReturnDocument.After },
            ct);
        if (redeemed is not null)
            return new AssistantCodeRedemption(ToDomain(redeemed), true);
        var replayed = await _collection.Find(d => d.CodeHash == codeHash).FirstOrDefaultAsync(ct);
        return replayed is null ? null : new AssistantCodeRedemption(ToDomain(replayed), false);
    }

    public Task AttachConnectionAsync(string id, string connectionId, CancellationToken ct = default) =>
        _collection.UpdateOneAsync(
            d => d.Id == id,
            Builders<AssistantAuthorizationRequestDocument>.Update.Set(d => d.ConnectionId, connectionId),
            cancellationToken: ct);

    public async Task<long> DeleteByUserIdAsync(string userId, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(userId))
            return 0;
        var result = await _collection.DeleteManyAsync(d => d.UserId == userId, ct);
        return result.IsAcknowledged ? result.DeletedCount : 0;
    }

    private static AssistantAuthorizationRequestDocument ToDocument(AssistantAuthorizationRequest request) =>
        new()
        {
            Id = request.Id,
            ClientId = request.ClientId,
            ClientName = request.ClientName,
            RedirectUri = request.RedirectUri,
            State = request.State,
            CodeChallenge = request.CodeChallenge,
            RequestedScopes = [.. request.RequestedScopes],
            BindingHash = request.BindingHash,
            CreatedAt = request.CreatedAt.UtcDateTime,
            ExpiresAt = request.ExpiresAt.UtcDateTime,
            DecidedAt = request.DecidedAt?.UtcDateTime,
            UserId = request.UserId,
            GrantedScopes = [.. request.GrantedScopes],
            CodeHash = request.CodeHash,
            CodeExpiresAt = request.CodeExpiresAt?.UtcDateTime,
            CodeRedeemedAt = request.CodeRedeemedAt?.UtcDateTime,
            ConnectionId = request.ConnectionId
        };

    private static AssistantAuthorizationRequest ToDomain(AssistantAuthorizationRequestDocument doc) =>
        new()
        {
            Id = doc.Id,
            ClientId = doc.ClientId,
            ClientName = doc.ClientName,
            RedirectUri = doc.RedirectUri,
            State = doc.State,
            CodeChallenge = doc.CodeChallenge,
            RequestedScopes = doc.RequestedScopes,
            BindingHash = doc.BindingHash,
            CreatedAt = Utc(doc.CreatedAt),
            ExpiresAt = Utc(doc.ExpiresAt),
            DecidedAt = doc.DecidedAt is { } decided ? Utc(decided) : null,
            UserId = doc.UserId,
            GrantedScopes = doc.GrantedScopes,
            CodeHash = doc.CodeHash,
            CodeExpiresAt = doc.CodeExpiresAt is { } codeExpiry ? Utc(codeExpiry) : null,
            CodeRedeemedAt = doc.CodeRedeemedAt is { } redeemed ? Utc(redeemed) : null,
            ConnectionId = doc.ConnectionId
        };

    private static DateTimeOffset Utc(DateTime value) => new(DateTime.SpecifyKind(value, DateTimeKind.Utc));
}
