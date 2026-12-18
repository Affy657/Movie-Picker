using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.AvatarFrames;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.AvatarFrames;

public sealed class AvatarFrameHandlersTests
{
    private const string UserId = "u1";
    private const string PastNight = "2026-05-01";
    private const string FutureNight = "2026-12-01";

    private sealed class FixedTimeProvider(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private readonly DateTimeOffset _now = new(2026, 6, 15, 12, 0, 0, TimeSpan.Zero);
    private readonly InMemoryUserRepository _users = new();
    private readonly Mock<IParticipantRepository> _participants = new();
    private readonly Mock<IEventRepository> _events = new();
    private readonly Mock<IMovieRepository> _movies = new();
    private readonly Mock<IMovieRatingRepository> _ratings = new();
    private readonly List<Participant> _ownParticipants = [];
    private readonly List<Event> _nights = [];
    private readonly List<Movie> _proposals = [];
    private readonly List<MovieRating> _ownRatings = [];

    public AvatarFrameHandlersTests()
    {
        _participants
            .Setup(r => r.ListByUserIdAsync(UserId, It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(() => _ownParticipants);
        _events
            .Setup(r => r.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((IReadOnlyCollection<string> ids, CancellationToken _) => _nights.Where(e => ids.Contains(e.Id)).ToList());
        _events
            .Setup(r => r.ListByCreatorUserIdAsync(UserId, It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(() => _nights.Where(e => e.CreatorUserId == UserId).ToList());
        _movies
            .Setup(r => r.ListByParticipantIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((IReadOnlyCollection<string> ids, CancellationToken _) => _proposals.Where(m => ids.Contains(m.ParticipantId)).ToList());
        _ratings
            .Setup(r => r.ListByParticipantIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync((IReadOnlyCollection<string> ids, CancellationToken _) => _ownRatings.Where(r => ids.Contains(r.ParticipantId)).ToList());
    }

    private AvatarFrameMilestonesReader Reader() =>
        new(_users, _participants.Object, _events.Object, _movies.Object, _ratings.Object, new FixedTimeProvider(_now));

    private GetAvatarFramesHandler GetHandler() => new(_users, Reader());

    private SetAvatarFrameHandler SetHandler() => new(_users, Reader(), new RecordingUnitOfWork(), new FixedTimeProvider(_now));

    private RemoveAvatarFrameHandler RemoveHandler() => new(_users, new RecordingUnitOfWork(), new FixedTimeProvider(_now));

    private async Task SeedUserAsync(Func<User, User>? change = null)
    {
        var user = new User
        {
            Id = UserId,
            Email = "alice@example.test",
            PasswordHash = "h",
            DisplayName = "Alice",
            Handle = "alice",
            CreatedAt = _now.AddYears(-1),
            UpdatedAt = _now.AddYears(-1)
        };
        await _users.AddAsync(change is null ? user : change(user));
    }

    private void AttendNight(string eventId, string date = PastNight, string? winnerMovieId = "winner", string creator = "host", bool anonymous = false)
    {
        _nights.Add(new Event
        {
            Id = eventId,
            Title = "Soirée",
            Slug = eventId,
            Date = date,
            Time = "20:00",
            CreatorUserId = creator,
            Config = new EventConfig { AnonymousProposals = anonymous },
            Winners = TestWinners.Won(winnerMovieId),
            CreatedAt = _now.AddMonths(-2),
            UpdatedAt = _now.AddMonths(-2)
        });
        _ownParticipants.Add(new Participant
        {
            Id = "p-" + eventId,
            EventId = eventId,
            UserId = UserId,
            Pseudo = "Alice",
            CreatedAt = _now.AddMonths(-2),
            UpdatedAt = _now.AddMonths(-2)
        });
    }

    private void Propose(string movieId, string eventId) =>
        _proposals.Add(new Movie
        {
            Id = movieId,
            EventId = eventId,
            ParticipantId = "p-" + eventId,
            TmdbId = 1,
            Title = "Film",
            Year = "2024",
            CreatedAt = _now.AddMonths(-2),
            UpdatedAt = _now.AddMonths(-2)
        });

    private void Rate(string movieId, string eventId) =>
        _ownRatings.Add(new MovieRating
        {
            Id = "r-" + movieId,
            EventId = eventId,
            MovieId = movieId,
            ParticipantId = "p-" + eventId,
            Value = 8,
            CreatedAt = _now,
            UpdatedAt = _now
        });

    private static string WeekDate(int weeksAgo) =>
        new DateTime(2026, 6, 8).AddDays(-7 * weeksAgo).ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);

    [Fact]
    public async Task Milestones_CountOnlyFinishedNightsWithADrawnFilm()
    {
        await SeedUserAsync();
        AttendNight("done");
        AttendNight("no-winner", winnerMovieId: null);
        AttendNight("upcoming", date: FutureNight);

        var milestones = await Reader().ReadAsync(UserId);

        Assert.Equal(1, milestones.NightsAttended);
    }

    [Fact]
    public async Task Milestones_CountTheFinishedNightsTheMemberCreated()
    {
        await SeedUserAsync();
        AttendNight("mine", creator: UserId);
        AttendNight("mine-upcoming", date: FutureNight, creator: UserId);
        AttendNight("theirs");

        var milestones = await Reader().ReadAsync(UserId);

        Assert.Equal(1, milestones.NightsHosted);
    }

    [Fact]
    public async Task Milestones_ReadTheBestStreakInWeeks()
    {
        await SeedUserAsync();
        AttendNight("w3", date: WeekDate(3));
        AttendNight("w2", date: WeekDate(2));
        AttendNight("w1", date: WeekDate(1));
        AttendNight("w8", date: WeekDate(8));

        var milestones = await Reader().ReadAsync(UserId);

        Assert.Equal(3, milestones.BestStreakWeeks);
    }

    [Fact]
    public async Task Milestones_CountTheOwnProposalsThatWon_OutsideAnonymousNights()
    {
        await SeedUserAsync();
        AttendNight("a", winnerMovieId: "m-a");
        AttendNight("b", winnerMovieId: "other");
        AttendNight("c", winnerMovieId: "m-c", anonymous: true);
        Propose("m-a", "a");
        Propose("m-b", "b");
        Propose("m-c", "c");

        var milestones = await Reader().ReadAsync(UserId);

        Assert.Equal(1, milestones.WinningProposals);
    }

    [Fact]
    public async Task Milestones_CountTheMoviesRated()
    {
        await SeedUserAsync();
        AttendNight("a");
        Rate("m1", "a");
        Rate("m2", "a");

        var milestones = await Reader().ReadAsync(UserId);

        Assert.Equal(2, milestones.MoviesRated);
    }

    [Fact]
    public async Task Milestones_ReadThePopcornRecordAndTheSupport()
    {
        await SeedUserAsync();
        await _users.RecordPopcornScoreAsync(UserId, 6200, null);
        await _users.MarkSupporterAsync(UserId, _now.AddDays(-3));

        var milestones = await Reader().ReadAsync(UserId);

        Assert.Equal(6200, milestones.PopcornBest);
        Assert.True(milestones.IsSupporter);
        Assert.Equal(0, milestones.NightsAttended);
    }

    [Fact]
    public async Task GetFrames_ListsEveryFrameWithItsProgressAndTheChosenOne()
    {
        await SeedUserAsync(u => u with { AvatarFrame = AvatarFrame.Popcorn });
        await _users.RecordPopcornScoreAsync(UserId, 5000, null);
        AttendNight("a");

        var response = await GetHandler().HandleAsync(UserId);

        Assert.Equal(AvatarFrame.Popcorn, response.Selected);
        Assert.Equal(AvatarFrameRules.All, response.Frames.Select(f => f.Id));
        var bronze = Assert.Single(response.Frames, f => f.Id == AvatarFrame.FilmBronze);
        Assert.Equal(new AvatarFrameItem { Id = AvatarFrame.FilmBronze, Unlocked = false, Current = 1, Target = 5 }, bronze);
        Assert.True(Assert.Single(response.Frames, f => f.Id == AvatarFrame.Popcorn).Unlocked);
    }

    [Fact]
    public async Task GetFrames_KeepsTheChosenFrameUnlocked_EvenWhenItsCountHasDropped()
    {
        await SeedUserAsync(u => u with { AvatarFrame = AvatarFrame.Critic });

        var response = await GetHandler().HandleAsync(UserId);

        Assert.True(Assert.Single(response.Frames, f => f.Id == AvatarFrame.Critic).Unlocked);
    }

    [Fact]
    public async Task SetFrame_SavesAnUnlockedFrame()
    {
        await SeedUserAsync();
        await _users.MarkSupporterAsync(UserId, _now.AddDays(-1));

        var profile = await SetHandler().HandleAsync(UserId, new SetAvatarFrameRequest { Frame = AvatarFrame.Patron });

        Assert.Equal(AvatarFrame.Patron, profile.AvatarFrame);
        Assert.Equal(AvatarFrame.Patron, (await _users.GetByIdAsync(UserId))!.AvatarFrame);
    }

    [Fact]
    public async Task SetFrame_RefusesALockedFrame()
    {
        await SeedUserAsync();

        var ex = await Assert.ThrowsAsync<BadRequestException>(
            () => SetHandler().HandleAsync(UserId, new SetAvatarFrameRequest { Frame = AvatarFrame.FilmGold }));

        Assert.Equal(ErrorCodes.AvatarFrameLocked, ex.Reason);
        Assert.Null((await _users.GetByIdAsync(UserId))!.AvatarFrame);
    }

    [Fact]
    public async Task SetFrame_AcceptsTheChosenFrame_EvenWhenItsCountHasDropped()
    {
        await SeedUserAsync(u => u with { AvatarFrame = AvatarFrame.Critic });

        var profile = await SetHandler().HandleAsync(UserId, new SetAvatarFrameRequest { Frame = AvatarFrame.Critic });

        Assert.Equal(AvatarFrame.Critic, profile.AvatarFrame);
    }

    [Fact]
    public async Task SetFrame_UnknownUser_IsNotFound()
    {
        await Assert.ThrowsAsync<NotFoundException>(
            () => SetHandler().HandleAsync("ghost", new SetAvatarFrameRequest { Frame = AvatarFrame.Patron }));
    }

    [Fact]
    public async Task RemoveFrame_ClearsTheChosenFrame()
    {
        await SeedUserAsync(u => u with { AvatarFrame = AvatarFrame.Flame });

        var profile = await RemoveHandler().HandleAsync(UserId);

        Assert.Null(profile.AvatarFrame);
        Assert.Null((await _users.GetByIdAsync(UserId))!.AvatarFrame);
    }
}
