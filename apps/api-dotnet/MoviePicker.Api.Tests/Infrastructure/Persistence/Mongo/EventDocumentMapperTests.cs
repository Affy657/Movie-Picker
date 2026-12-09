using MongoDB.Bson;
using MongoDB.Bson.Serialization;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.Mongo;

public sealed class EventDocumentMapperTests
{
    [Fact]
    public void ALegacyDocumentStillCarryingAHostToken_IsReadWithoutIt()
    {
        var legacy = new BsonDocument
        {
            { "_id", ObjectId.GenerateNewId() },
            { "title", "Soirée" },
            { "date", "2026-01-01" },
            { "time", "20:00" },
            { "hostToken", "legacy-token" },
            { "slug", "soiree" },
            { "creatorUserId", new ObjectId("507f1f77bcf86cd799439011") },
            { "winners", new BsonArray() },
            { "createdAt", new DateTime(2020, 1, 1, 0, 0, 0, DateTimeKind.Utc) },
            { "updatedAt", new DateTime(2020, 1, 2, 0, 0, 0, DateTimeKind.Utc) }
        };

        var domain = EventDocumentMapper.ToDomain(BsonSerializer.Deserialize<EventDocument>(legacy));

        Assert.Equal("soiree", domain.Slug);
        Assert.Equal("507f1f77bcf86cd799439011", domain.CreatorUserId);
    }

    [Fact]
    public void ToDocument_NoLongerWritesAHostToken()
    {
        var written = EventDocumentMapper.ToDocument(new EventEntityBuilder().WithId(ObjectId.GenerateNewId().ToString()).Build()).ToBsonDocument();

        Assert.False(written.Contains("hostToken"));
    }

    [Fact]
    public void LetterboxdRatings_SurviveTheRoundTrip_AndOlderEventsShowTmdb()
    {
        var evt = new EventEntityBuilder().WithId(ObjectId.GenerateNewId().ToString()).Build() with
        {
            Config = new EventConfig { LetterboxdRatings = true }
        };
        var legacy = new BsonDocument
        {
            { "wheelMode", "strictRandom" },
            { "richSharePreview", true }
        };

        var written = EventDocumentMapper.ToDocument(evt);

        Assert.True(EventDocumentMapper.ToDomain(written).Config!.LetterboxdRatings);
        Assert.False(BsonSerializer.Deserialize<EventConfigDocument>(legacy).LetterboxdRatings);
    }

    [Fact]
    public void ToDomain_WithoutConfig_MapsBasicFields()
    {
        var doc = new EventDocument
        {
            Id = "evt1",
            Title = "Soirée",
            Date = "2026-01-01",
            Time = "20:00",
            Slug = "soiree",
            Config = null,
            ClosedAt = null,
            Winners = [],
            CreatedAt = new DateTime(2020, 1, 1, 0, 0, 0, DateTimeKind.Utc),
            UpdatedAt = new DateTime(2020, 1, 2, 0, 0, 0, DateTimeKind.Utc)
        };

        var domain = EventDocumentMapper.ToDomain(doc);

        Assert.Equal("evt1", domain.Id);
        Assert.Equal("Soirée", domain.Title);
        Assert.Equal("2026-01-01", domain.Date);
        Assert.Equal("20:00", domain.Time);
        Assert.Equal("soiree", domain.Slug);
        Assert.Null(domain.Config);
        Assert.Null(domain.ClosedAt);
        Assert.Empty(domain.Winners);
        Assert.Equal(new DateTimeOffset(2020, 1, 1, 0, 0, 0, TimeSpan.Zero), domain.CreatedAt);
        Assert.Equal(new DateTimeOffset(2020, 1, 2, 0, 0, 0, TimeSpan.Zero), domain.UpdatedAt);
        Assert.Null(domain.CreatorUserId);
    }

    [Fact]
    public void ToDomain_And_ToDocument_RoundTrip_CreatorUserId()
    {
        var doc = new EventDocument
        {
            Id = "evt1",
            Title = "Soirée",
            Date = "2026-01-01",
            Time = "20:00",
            Slug = "s",
            CreatorUserId = "507f1f77bcf86cd799439011",
            Config = null,
            ClosedAt = null,
            Winners = [],
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        var domain = EventDocumentMapper.ToDomain(doc);
        Assert.Equal("507f1f77bcf86cd799439011", domain.CreatorUserId);

        var back = EventDocumentMapper.ToDocument(domain);
        Assert.Equal(doc.CreatorUserId, back.CreatorUserId);
    }

    [Fact]
    public void ToDomain_WithConfig_MapsConfig()
    {
        var config = new EventConfigDocument
        {
            Theme = "SF",
            MaxProposalsPerParticipant = 5
        };
        var doc = new EventDocument
        {
            Id = "evt1",
            Title = "Soirée",
            Date = "2026-01-01",
            Time = "20:00",
            Slug = "s",
            Config = config,
            ClosedAt = null,
            Winners = [],
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        var domain = EventDocumentMapper.ToDomain(doc);

        Assert.NotNull(domain.Config);
        Assert.Equal("SF", domain.Config.Theme);
        Assert.Equal(5, domain.Config.MaxProposalsPerParticipant);
    }

    [Fact]
    public void ToDocument_ComputesStartAtUtcFromParisDateAndTime()
    {
        var evt = new EventEntityBuilder().WithId("evt1").WithSlug("soiree").Build() with
        {
            Date = "2026-07-14",
            Time = "21:00"
        };

        var doc = EventDocumentMapper.ToDocument(evt);

        Assert.Equal(new DateTime(2026, 7, 14, 19, 0, 0, DateTimeKind.Utc), doc.StartAtUtc);
    }

    [Fact]
    public void ToDocument_LeavesStartAtUtcNull_WhenTheDateCannotBeParsed()
    {
        var evt = new EventEntityBuilder().WithId("evt1").WithSlug("soiree").Build() with
        {
            Date = "bientôt",
            Time = "21:00"
        };

        Assert.Null(EventDocumentMapper.ToDocument(evt).StartAtUtc);
    }

    [Fact]
    public void ToDocument_WithConfig_RoundTrips()
    {
        var evt = new Event
        {
            Id = "evt1",
            Title = "Soirée",
            Date = "2026-01-01",
            Time = "20:00",
            Slug = "s",
            Config = new EventConfig { Theme = "Comédie", MaxProposalsPerParticipant = 3, MaxVotesPerParticipant = 4 },
            ClosedAt = null,
            Winners = [],
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var doc = EventDocumentMapper.ToDocument(evt);
        var back = EventDocumentMapper.ToDomain(doc);
        Assert.Equal(evt.Id, back.Id);
        Assert.Equal(evt.Config?.Theme, back.Config?.Theme);
        Assert.Equal(evt.Config?.MaxProposalsPerParticipant, back.Config?.MaxProposalsPerParticipant);
        Assert.Equal(4, back.Config?.MaxVotesPerParticipant);
        Assert.Equal(WheelMode.WeightedByVotes, back.Config?.WheelMode);
    }

    [Fact]
    public void ToDomain_WithWheelMode_RoundTrips()
    {
        var evt = new Event
        {
            Id = "evt1",
            Title = "Soirée",
            Date = "2026-01-01",
            Time = "20:00",
            Slug = "s",
            Config = new EventConfig
            {
                WheelMode = WheelMode.WeightedByVotes
            },
            ClosedAt = null,
            Winners = [],
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };
        var doc = EventDocumentMapper.ToDocument(evt);
        var back = EventDocumentMapper.ToDomain(doc);
        Assert.Equal(WheelMode.WeightedByVotes, back.Config?.WheelMode);
    }

    [Fact]
    public void ToDomain_MaxProposals_ReadsValue()
    {
        var config = new EventConfigDocument
        {
            MaxProposalsPerParticipant = 7
        };
        var doc = new EventDocument
        {
            Id = "evt1",
            Title = "Soirée",
            Date = "2026-01-01",
            Time = "20:00",
            Slug = "s",
            Config = config,
            ClosedAt = null,
            Winners = [],
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        var domain = EventDocumentMapper.ToDomain(doc);

        Assert.Equal(7, domain.Config?.MaxProposalsPerParticipant);
    }

    [Fact]
    public void ToDomain_LimitsStoredAboveTheCurrentCaps_ReadAsTheCaps()
    {
        var doc = new EventDocument
        {
            Id = "evt1",
            Title = "Soirée",
            Date = "2026-01-01",
            Time = "20:00",
            Slug = "s",
            Config = new EventConfigDocument { MaxParticipants = 300, MaxProposalsPerParticipant = 100 },
            Winners = [],
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        var domain = EventDocumentMapper.ToDomain(doc);

        Assert.Equal(EventConfig.MaxParticipantsCap, domain.Config?.MaxParticipants);
        Assert.Equal(EventConfig.MaxProposalsPerParticipantCap, domain.Config?.MaxProposalsPerParticipant);
    }

    [Fact]
    public void ToDocument_WithWinnerPickedAt_RoundTrips()
    {
        var pickedAt = new DateTimeOffset(2026, 5, 1, 18, 30, 0, TimeSpan.Zero);
        var evt = new Event
        {
            Id = "evt1",
            Title = "Soirée",
            Date = "2026-01-01",
            Time = "20:00",
            Slug = "s",
            Winners = [TestWinners.Pick("mov1", WinnerPickMethod.Wheel, pickedAt)],
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        var back = EventDocumentMapper.ToDomain(EventDocumentMapper.ToDocument(evt));

        var winner = Assert.Single(back.Winners);
        Assert.Equal("mov1", winner.MovieId);
        Assert.Equal(WinnerPickMethod.Wheel, winner.Method);
        Assert.Equal(pickedAt, winner.PickedAt);
    }

    [Fact]
    public void ToDocument_WithRecurrenceAnchorDay_RoundTrips()
    {
        var evt = new Event
        {
            Id = "507f1f77bcf86cd799439011",
            Title = "Fin de mois",
            Date = "2026-02-28",
            Time = "20:30",
            Slug = "fin-de-mois",
            Recurrence = RecurrenceFrequency.Monthly,
            RecurrenceAnchorDay = 31,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        var back = EventDocumentMapper.ToDomain(EventDocumentMapper.ToDocument(evt));

        Assert.Equal(31, back.RecurrenceAnchorDay);
    }

    [Fact]
    public void ToDocument_WithWatchlistCleanedAt_RoundTrips()
    {
        var cleanedAt = new DateTimeOffset(2026, 5, 2, 9, 0, 0, TimeSpan.Zero);
        var evt = new Event
        {
            Id = "evt1",
            Title = "Soirée",
            Date = "2026-01-01",
            Time = "20:00",
            Slug = "s",
            WatchlistCleanedAt = cleanedAt,
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        var doc = EventDocumentMapper.ToDocument(evt);
        var back = EventDocumentMapper.ToDomain(doc);

        Assert.Equal(cleanedAt.UtcDateTime, doc.WatchlistCleanedAt);
        Assert.Equal(cleanedAt, back.WatchlistCleanedAt);
    }

    [Fact]
    public void ToDomain_WithoutWatchlistCleanedAt_LeavesItNull()
    {
        var doc = new EventDocument
        {
            Id = "evt1",
            Title = "Soirée",
            Date = "2026-01-01",
            Time = "20:00",
            Slug = "s"
        };

        Assert.Null(EventDocumentMapper.ToDomain(doc).WatchlistCleanedAt);
    }

    [Fact]
    public void ToDomain_WithoutAWinnersList_HasNoWinner()
    {
        var doc = new EventDocument
        {
            Id = "507f1f77bcf86cd799439011",
            Slug = "s",
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        Assert.Empty(EventDocumentMapper.ToDomain(doc).Winners);
    }

    [Fact]
    public void ToDocument_WritesTheWinnersListOnly_NoLegacyWinnerField()
    {
        var evt = new Event
        {
            Id = "507f1f77bcf86cd799439011",
            Slug = "s",
            Winners = TestWinners.Won("507f1f77bcf86cd799439012", "507f1f77bcf86cd799439013"),
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        var bson = EventDocumentMapper.ToDocument(evt).ToBsonDocument();

        Assert.Equal(2, bson["winners"].AsBsonArray.Count);
        Assert.False(bson.Contains("winnerMovieId"));
        Assert.False(bson.Contains("winnerPickMethod"));
        Assert.False(bson.Contains("winnerPickedAt"));
    }

    [Fact]
    public void ToDocument_WinnerCountRoundTrips()
    {
        var evt = new Event
        {
            Id = "evt1",
            Slug = "s",
            Config = new EventConfig { WinnerCount = 4 },
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        var back = EventDocumentMapper.ToDomain(EventDocumentMapper.ToDocument(evt));

        Assert.Equal(4, back.Config!.WinnerCount);
    }

    [Fact]
    public void ToDocument_RemovedPeopleRoundTrip_AndANightWithoutAnyWritesNone()
    {
        var night = new EventEntityBuilder().WithId("507f1f77bcf86cd799439011").WithSlug("s").Build() with
        {
            RemovedUserIds = ["507f1f77bcf86cd799439013"]
        };

        Assert.Equal(night.RemovedUserIds, EventDocumentMapper.ToDomain(EventDocumentMapper.ToDocument(night)).RemovedUserIds);
        Assert.False(EventDocumentMapper.ToDocument(night with { RemovedUserIds = [] }).ToBsonDocument().Contains("removedUserIds"));
        Assert.Empty(EventDocumentMapper.ToDomain(new EventDocument { Id = night.Id, Slug = "s" }).RemovedUserIds);
    }

    [Fact]
    public void ToDocument_CoHostsRoundTrip_AndANightWithoutAnyWritesNone()
    {
        var night = new EventEntityBuilder().WithId("507f1f77bcf86cd799439011").WithSlug("s").Build() with
        {
            CoHostUserIds = ["507f1f77bcf86cd799439014", "507f1f77bcf86cd799439015"]
        };

        Assert.Equal(night.CoHostUserIds, EventDocumentMapper.ToDomain(EventDocumentMapper.ToDocument(night)).CoHostUserIds);
        Assert.False(EventDocumentMapper.ToDocument(night with { CoHostUserIds = [] }).ToBsonDocument().Contains("coHostUserIds"));
        Assert.Empty(EventDocumentMapper.ToDomain(new EventDocument { Id = night.Id, Slug = "s" }).CoHostUserIds);
    }

    [Fact]
    public void ToDocument_AnonymousProposalsRoundTrip_AndAnOpenNightWritesNone()
    {
        var night = new EventEntityBuilder().WithId("507f1f77bcf86cd799439011").WithSlug("s")
            .WithConfig(new EventConfig { AnonymousProposals = true })
            .Build();

        Assert.True(EventDocumentMapper.ToDomain(EventDocumentMapper.ToDocument(night)).Config!.AnonymousProposals);
        var open = EventDocumentMapper.ToDocument(night with { Config = new EventConfig() }).ToBsonDocument();
        Assert.False(open["config"].AsBsonDocument.Contains("anonymousProposals"));
    }

    [Fact]
    public void ToDocument_GroupRoundTrips_AndANightWithoutGroupWritesNone()
    {
        var grouped = new Event
        {
            Id = "507f1f77bcf86cd799439011",
            Slug = "s",
            GroupId = "507f1f77bcf86cd799439012",
            CreatedAt = DateTimeOffset.UtcNow,
            UpdatedAt = DateTimeOffset.UtcNow
        };

        Assert.Equal(grouped.GroupId, EventDocumentMapper.ToDomain(EventDocumentMapper.ToDocument(grouped)).GroupId);
        Assert.False(EventDocumentMapper.ToDocument(grouped with { GroupId = "" }).ToBsonDocument().Contains("groupId"));
    }

    [Fact]
    public void ToDomain_ConfigWithoutWinnerCount_DefaultsToOne()
    {
        var doc = new EventDocument
        {
            Id = "507f1f77bcf86cd799439011",
            Slug = "s",
            Config = new EventConfigDocument(),
            CreatedAt = DateTime.UtcNow,
            UpdatedAt = DateTime.UtcNow
        };

        Assert.Equal(EventConfig.DefaultWinnerCount, EventDocumentMapper.ToDomain(doc).Config!.WinnerCount);
    }

    [Theory]
    [InlineData(null, true, 16)]
    [InlineData(null, false, null)]
    [InlineData(10, true, 10)]
    public void ToConfigDomain_ReadsTheAgeLimit_AndTheAdultSwitchOfOlderNights(int? maxAgeRating, bool hideAdultTitles, int? expected)
    {
        var config = EventDocumentMapper.ToConfigDomain(new EventConfigDocument
        {
            MaxAgeRating = maxAgeRating,
            HideAdultTitles = hideAdultTitles
        });

        Assert.Equal(expected, config.MaxAgeRating);
    }

    [Theory]
    [InlineData(12, true)]
    [InlineData(null, false)]
    public void ToConfigDocument_KeepsTheAdultSwitchForTheRevisionBefore(int? maxAgeRating, bool hideAdultTitles)
    {
        var doc = EventDocumentMapper.ToConfigDocument(new EventConfig { MaxAgeRating = maxAgeRating });

        Assert.Equal(maxAgeRating, doc.MaxAgeRating);
        Assert.Equal(hideAdultTitles, doc.HideAdultTitles);
    }
}
