using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.TriggerWarnings;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.Mongo;

public sealed class UserDocumentMapperMappingTests
{
    private static readonly DateTime Utc = new(2025, 1, 1, 0, 0, 0, DateTimeKind.Utc);

    [Theory]
    [InlineData("blue", AccentColor.Blue)]
    [InlineData("green", AccentColor.Green)]
    [InlineData("purple", AccentColor.Purple)]
    [InlineData("pink", AccentColor.Pink)]
    [InlineData("orange", AccentColor.Orange)]
    [InlineData("teal", AccentColor.Teal)]
    [InlineData("lime", AccentColor.Lime)]
    [InlineData("gold", AccentColor.Gold)]
    [InlineData("red", AccentColor.Pink)]
    [InlineData("cyan", AccentColor.Teal)]
    [InlineData("indigo", AccentColor.Purple)]
    [InlineData("BLUE", AccentColor.Blue)]
    [InlineData("default", AccentColor.Default)]
    [InlineData("unknown", AccentColor.Default)]
    [InlineData(null, AccentColor.Default)]
    public void ParseAccent_MapsKnownColors(string? stored, AccentColor expected)
    {
        Assert.Equal(expected, UserDocumentMapper.ParseAccent(stored));
    }

    [Theory]
    [InlineData(AccentColor.Blue, "blue")]
    [InlineData(AccentColor.Green, "green")]
    [InlineData(AccentColor.Purple, "purple")]
    [InlineData(AccentColor.Pink, "pink")]
    [InlineData(AccentColor.Orange, "orange")]
    [InlineData(AccentColor.Teal, "teal")]
    [InlineData(AccentColor.Lime, "lime")]
    [InlineData(AccentColor.Gold, "gold")]
    [InlineData(AccentColor.Default, null)]
    public void AccentToString_MapsKnownColors(AccentColor color, string? expected)
    {
        Assert.Equal(expected, UserDocumentMapper.AccentToString(color));
    }

    [Theory]
    [InlineData("ten", RatingScale.Ten)]
    [InlineData("five", RatingScale.Five)]
    [InlineData("TEN", RatingScale.Ten)]
    [InlineData("unknown", RatingScale.Five)]
    [InlineData(null, RatingScale.Five)]
    public void ParseRatingScale_MapsKnownValues(string? stored, RatingScale expected)
    {
        Assert.Equal(expected, UserDocumentMapper.ParseRatingScale(stored));
    }

    [Theory]
    [InlineData(RatingScale.Ten, "ten")]
    [InlineData(RatingScale.Five, "five")]
    public void RatingScaleToString_MapsKnownValues(RatingScale scale, string expected)
    {
        Assert.Equal(expected, UserDocumentMapper.RatingScaleToString(scale));
    }

    [Fact]
    public void RatingScale_RoundTripsThroughDocument()
    {
        var user = new User
        {
            Id = "1",
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            RatingScale = RatingScale.Ten,
            CreatedAt = new DateTimeOffset(Utc),
            UpdatedAt = new DateTimeOffset(Utc)
        };

        var back = UserDocumentMapper.ToDomain(UserDocumentMapper.ToDocument(user));

        Assert.Equal(RatingScale.Ten, back.RatingScale);
    }

    [Fact]
    public void HiddenTriggerWarnings_RoundTripThroughDocument()
    {
        var user = new User
        {
            Id = "507f1f77bcf86cd799439011",
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            HiddenTriggerWarnings = [TriggerWarning.AnimalDeath, TriggerWarning.Suicide],
            CreatedAt = new DateTimeOffset(Utc),
            UpdatedAt = new DateTimeOffset(Utc)
        };

        var doc = UserDocumentMapper.ToDocument(user);

        Assert.Equal(["animalDeath", "suicide"], doc.HiddenTriggerWarnings);
        Assert.Equal([TriggerWarning.AnimalDeath, TriggerWarning.Suicide], UserDocumentMapper.ToDomain(doc).HiddenTriggerWarnings);
    }

    [Theory]
    [InlineData(AvatarFrame.FilmGold, "filmGold")]
    [InlineData(AvatarFrame.Patron, "patron")]
    [InlineData(null, null)]
    public void AvatarFrame_RoundTripsThroughDocument(AvatarFrame? frame, string? stored)
    {
        var user = new User
        {
            Id = "1",
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            AvatarFrame = frame,
            CreatedAt = new DateTimeOffset(Utc),
            UpdatedAt = new DateTimeOffset(Utc)
        };

        var doc = UserDocumentMapper.ToDocument(user);

        Assert.Equal(stored, doc.AvatarFrame);
        Assert.Equal(frame, UserDocumentMapper.ToDomain(doc).AvatarFrame);
    }

    [Theory]
    [InlineData("somethingRemoved")]
    [InlineData("")]
    public void AvatarFrame_UnknownStoredName_ReadsAsNoFrame(string stored)
    {
        Assert.Null(UserDocumentMapper.ParseAvatarFrame(stored));
    }

    [Fact]
    public void HiddenTriggerWarnings_UnknownStoredName_IsDropped()
    {
        var doc = new UserDocument
        {
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            UiTheme = "system",
            HiddenTriggerWarnings = ["suicide", "somethingRemoved"],
            CreatedAt = Utc,
            UpdatedAt = Utc
        };

        Assert.Equal([TriggerWarning.Suicide], UserDocumentMapper.ToDomain(doc).HiddenTriggerWarnings);
    }

    [Theory]
    [InlineData(true)]
    [InlineData(false)]
    public void DimWatched_RoundTripsThroughDocument(bool dimWatched)
    {
        var user = new User
        {
            Id = "1",
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            DimWatched = dimWatched,
            CreatedAt = new DateTimeOffset(Utc),
            UpdatedAt = new DateTimeOffset(Utc)
        };

        var doc = UserDocumentMapper.ToDocument(user);

        Assert.Equal(dimWatched, doc.DimWatched);
        Assert.Equal(dimWatched, UserDocumentMapper.ToDomain(doc).DimWatched);
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    [InlineData(false, false)]
    public void LetterboxdSyncTogglesAndCounts_RoundTripThroughDocument(bool syncWatchlist, bool syncWatched)
    {
        var user = new User
        {
            Id = "1",
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            LetterboxdSyncWatchlist = syncWatchlist,
            LetterboxdSyncWatched = syncWatched,
            LetterboxdWatchlistCount = 12,
            LetterboxdWatchedCount = 340,
            CreatedAt = new DateTimeOffset(Utc),
            UpdatedAt = new DateTimeOffset(Utc)
        };

        var back = UserDocumentMapper.ToDomain(UserDocumentMapper.ToDocument(user));

        Assert.Equal(
            (syncWatchlist, syncWatched, 12, 340),
            (back.LetterboxdSyncWatchlist, back.LetterboxdSyncWatched, back.LetterboxdWatchlistCount, back.LetterboxdWatchedCount));
    }

    [Fact]
    public void ToDomain_NullableFieldsAbsent_AppliesDefaults()
    {
        var doc = new UserDocument
        {
            Id = "1",
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            UiTheme = "system",
            CreatedAt = Utc,
            UpdatedAt = Utc
        };

        var user = UserDocumentMapper.ToDomain(doc);

        Assert.Equal(string.Empty, user.Handle);
        Assert.Null(user.Bio);
        Assert.True(user.IsProfilePublic);
        Assert.True(user.IsWatchlistPublic);
        Assert.True(user.IsWatchedPublic);
        Assert.Equal(string.Empty, user.AvatarId);
        Assert.Equal(AccentColor.Default, user.AccentColor);
        Assert.Equal(RatingScale.Five, user.RatingScale);
        Assert.False(user.DimWatched);
        Assert.Empty(user.HiddenTriggerWarnings);
        Assert.True(user.LetterboxdSyncWatchlist);
        Assert.False(user.LetterboxdSyncWatched);
        Assert.Equal((0, 0), (user.LetterboxdWatchlistCount, user.LetterboxdWatchedCount));
        Assert.True(user.NotifiesOn(UserNotificationType.ParticipantJoined));
        Assert.True(user.NotifiesOn(UserNotificationType.EventReminder1h));
        Assert.True(user.NotifiesOn(UserNotificationType.EventReminder24h));
        Assert.True(user.NotifiesOn(UserNotificationType.MovieAdded));
        Assert.True(user.NotifiesOn(UserNotificationType.MoviePicked));
        Assert.True(user.NotifiesOn(UserNotificationType.EventDeleted));
        Assert.True(user.NotifiesOn(UserNotificationType.NewFollower));
        Assert.True(user.NotifiesOn(UserNotificationType.EventInvitation));
        Assert.True(user.NotifiesOn(UserNotificationType.EventPending));
    }

    [Fact]
    public void ToDomain_NotificationFlagsDisabled_Preserved()
    {
        var doc = new UserDocument
        {
            Id = "1",
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            UiTheme = "system",
            NotifyOnParticipantJoined = false,
            NotifyEventReminder = false,
            NotifyOnMovieAdded = false,
            NotifyOnMoviePicked = false,
            NotifyOnEventDeleted = false,
            NotifyOnNewFollower = false,
            IsProfilePublic = false,
            IsWatchlistPublic = false,
            IsWatchedPublic = false,
            CreatedAt = Utc,
            UpdatedAt = Utc
        };

        var user = UserDocumentMapper.ToDomain(doc);

        Assert.False(user.IsProfilePublic);
        Assert.False(user.IsWatchlistPublic);
        Assert.False(user.IsWatchedPublic);
        Assert.False(user.NotifiesOn(UserNotificationType.ParticipantJoined));
        Assert.False(user.NotifiesOn(UserNotificationType.NewFollower));
    }

    [Fact]
    public void ToDocument_EmptyOptionalFields_StoredAsNull()
    {
        var user = new User
        {
            Id = "1",
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            Handle = string.Empty,
            Bio = null,
            AvatarId = string.Empty,
            AccentColor = AccentColor.Default,
            IsProfilePublic = false,
            IsWatchlistPublic = false,
            IsWatchedPublic = false,
            CreatedAt = new DateTimeOffset(Utc),
            UpdatedAt = new DateTimeOffset(Utc)
        };

        var doc = UserDocumentMapper.ToDocument(user);

        Assert.Null(doc.Handle);
        Assert.Null(doc.Bio);
        Assert.Null(doc.AvatarId);
        Assert.Null(doc.AccentColor);
        Assert.False(doc.IsProfilePublic);
        Assert.False(doc.IsWatchlistPublic);
        Assert.False(doc.IsWatchedPublic);
    }

    [Fact]
    public void ToDocument_PopulatedFields_Persisted()
    {
        var user = new User
        {
            Id = "1",
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            Handle = "alice",
            Bio = "hi",
            AvatarId = "bolt",
            UiTheme = UiThemePreference.Light,
            AccentColor = AccentColor.Purple,
            CreatedAt = new DateTimeOffset(Utc),
            UpdatedAt = new DateTimeOffset(Utc)
        };

        var doc = UserDocumentMapper.ToDocument(user);

        Assert.Equal("alice", doc.Handle);
        Assert.Equal("hi", doc.Bio);
        Assert.Equal("bolt", doc.AvatarId);
        Assert.Equal("light", doc.UiTheme);
        Assert.Equal("purple", doc.AccentColor);
    }

    [Fact]
    public void AccentColor_RoundTripsThroughDocument()
    {
        var user = new User
        {
            Id = "1",
            Email = "a@b.c",
            PasswordHash = "x",
            DisplayName = "n",
            AccentColor = AccentColor.Teal,
            CreatedAt = new DateTimeOffset(Utc),
            UpdatedAt = new DateTimeOffset(Utc)
        };

        var back = UserDocumentMapper.ToDomain(UserDocumentMapper.ToDocument(user));

        Assert.Equal(AccentColor.Teal, back.AccentColor);
    }
}
