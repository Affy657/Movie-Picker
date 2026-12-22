using MongoDB.Bson;
using MongoDB.Bson.Serialization.Attributes;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

[BsonIgnoreExtraElements]
public sealed class AssistantAuthorizationRequestDocument
{
    [BsonId]
    [BsonRepresentation(BsonType.ObjectId)]
    public string Id { get; set; } = string.Empty;

    [BsonElement("clientId")]
    public string ClientId { get; set; } = string.Empty;

    [BsonElement("clientName")]
    public string ClientName { get; set; } = string.Empty;

    [BsonElement("redirectUri")]
    public string RedirectUri { get; set; } = string.Empty;

    [BsonElement("state")]
    public string? State { get; set; }

    [BsonElement("codeChallenge")]
    public string CodeChallenge { get; set; } = string.Empty;

    [BsonElement("requestedScopes")]
    public List<string> RequestedScopes { get; set; } = [];

    [BsonElement("bindingHash")]
    public string BindingHash { get; set; } = string.Empty;

    [BsonElement("createdAt")]
    public DateTime CreatedAt { get; set; }

    [BsonElement("expiresAt")]
    public DateTime ExpiresAt { get; set; }

    [BsonElement("decidedAt")]
    public DateTime? DecidedAt { get; set; }

    [BsonElement("userId")]
    public string? UserId { get; set; }

    [BsonElement("grantedScopes")]
    public List<string> GrantedScopes { get; set; } = [];

    [BsonElement("codeHash")]
    public string? CodeHash { get; set; }

    [BsonElement("codeExpiresAt")]
    public DateTime? CodeExpiresAt { get; set; }

    [BsonElement("codeRedeemedAt")]
    public DateTime? CodeRedeemedAt { get; set; }

    [BsonElement("connectionId")]
    public string? ConnectionId { get; set; }
}
