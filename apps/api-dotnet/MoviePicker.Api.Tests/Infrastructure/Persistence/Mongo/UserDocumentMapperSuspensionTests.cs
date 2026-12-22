using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.Mongo;

public sealed class UserDocumentMapperSuspensionTests
{
    private static readonly DateTimeOffset Since = new(2026, 12, 22, 9, 30, 0, TimeSpan.Zero);

    private static User UserWith(AccountSuspension? suspension) =>
        new() { Id = "507f1f77bcf86cd799439011", Email = "test@example.com", AvatarId = "bolt", Suspension = suspension };

    [Fact]
    public void ToDocument_ActiveAccount_WritesNoSuspension()
    {
        var doc = UserDocumentMapper.ToDocument(UserWith(null));

        Assert.Null(doc.Suspension);
        Assert.False(doc.ToBsonDocument().Contains("suspension"));
    }

    [Fact]
    public void RoundTrip_SuspendedAccount_KeepsTheDateAndTheRule()
    {
        var suspension = new AccountSuspension(Since, ModerationRule.SpamOrBot);

        var doc = UserDocumentMapper.ToDocument(UserWith(suspension));
        var restored = UserDocumentMapper.ToDomain(BsonSerializer.Deserialize<UserDocument>(doc.ToBsonDocument()));

        Assert.Equal(suspension, restored.Suspension);
        Assert.Equal("spam_or_bot", doc.ToBsonDocument()["suspension"]["rule"].AsString);
    }

    [Fact]
    public void Read_DocumentWrittenBeforeTheFeature_IsNotSuspended()
    {
        var doc = BsonSerializer.Deserialize<UserDocument>(
            new BsonDocument { { "_id", ObjectId.GenerateNewId() }, { "displayName", "Léa" }, { "passwordHash", "" } });

        Assert.Null(UserDocumentMapper.ToDomain(doc).Suspension);
    }

    [Fact]
    public void Read_RuleThisVersionDoesNotKnow_KeepsTheSuspension_WithoutNamingARule()
    {
        var doc = BsonSerializer.Deserialize<UserDocument>(new BsonDocument
        {
            { "_id", ObjectId.GenerateNewId() },
            { "displayName", "Bot" },
            { "passwordHash", "" },
            { "suspension", new BsonDocument { { "since", Since.UtcDateTime }, { "rule", "rule_added_later" } } }
        });

        Assert.Equal(new AccountSuspension(Since, null), UserDocumentMapper.ToDomain(doc).Suspension);
    }
}
