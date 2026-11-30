using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.SeenMarks;
using MoviePicker.Api.Application.UseCases.UserMovies;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.UseCases.Watched;
using Xunit;
using static MoviePicker.Api.Tests.UseCases.Watched.WatchedTestKit;

namespace MoviePicker.Api.Tests.UseCases.SeenMarks;

public sealed class WatchedSeenMarksTests
{
    private const int Dune = 693134;
    private const int Heat = 949;

    private readonly WatchedTestKit _kit = new();
    private readonly InMemorySeenMarkRepository _marks = new();

    private WatchedSeenMarks Sut(IUserRepository? users = null, WatchedHistoryReader? history = null) => new(
        _kit.Participants,
        _kit.Movies,
        users ?? _kit.Users,
        _marks,
        _kit.Events,
        history ?? _kit.History,
        NullLogger<WatchedSeenMarks>.Instance);

    private WatchedHistoryReader HistoryReadOnlyAllAtOnce(int readers)
    {
        var started = 0;
        var everyoneStarted = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        var participants = new Mock<IParticipantRepository>();
        participants
            .Setup(p => p.ListByUserIdAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<CancellationToken>()))
            .Returns(async (string userId, int limit, CancellationToken ct) =>
            {
                if (Interlocked.Increment(ref started) == readers)
                    everyoneStarted.SetResult();
                await everyoneStarted.Task.WaitAsync(TimeSpan.FromSeconds(5), ct);
                return await _kit.Participants.ListByUserIdAsync(userId, limit, ct);
            });
        return new WatchedHistoryReader(participants.Object, _kit.Events, _kit.Movies, _kit.Ratings, _kit.Watched, _kit.Clock);
    }

    private async Task<Event> OpenNightAsync() =>
        await _kit.Events.AddAsync(new Event
        {
            Title = "Vendredi ciné",
            Date = "2026-12-05",
            Time = "20:30",
            Slug = "vendredi-cine",
            CreatedAt = Start,
            UpdatedAt = Start
        });

    private async Task<Participant> JoinAsync(Event night, string? userId, string pseudo)
    {
        if (userId is not null)
            await _kit.AccountAsync(userId);
        return await _kit.Participants.AddAsync(new Participant
        {
            EventId = night.Id,
            UserId = userId,
            Pseudo = pseudo,
            CreatedAt = Start,
            UpdatedAt = Start
        });
    }

    private Task<Movie> ProposeAsync(Event night, Participant proposer, int tmdbId, MovieMediaType mediaType = MovieMediaType.Movie) =>
        _kit.Movies.InsertAsync(new Movie
        {
            EventId = night.Id,
            ParticipantId = proposer.Id,
            TmdbId = tmdbId,
            MediaType = mediaType,
            Title = $"Film {tmdbId}",
            Year = "2024",
            CreatedAt = Start,
            UpdatedAt = Start
        });

    private async Task HideAsync(string userId, bool profile = false, bool watched = false)
    {
        var user = await _kit.Users.GetByIdAsync(userId);
        await _kit.Users.UpdateAsync(user! with
        {
            IsProfilePublic = !profile,
            IsWatchedPublic = !watched
        });
    }

    private async Task<IReadOnlyList<SeenMark>> MarksOfAsync(Movie movie) =>
        await _marks.ListByEventAndMovieIdsAsync([movie.EventId], [movie.Id]);

    [Fact]
    public async Task MarkProposalAsync_MarksEveryParticipantWhoseSharedWatchedFilmsHoldTheTitle()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        var lea = await JoinAsync(night, Me, "Léa");
        await _kit.MarkAsync(Dune, owner: Me);
        var movie = await ProposeAsync(night, hugo, Dune);

        await Sut().MarkProposalAsync(night, movie);

        var mark = Assert.Single(await MarksOfAsync(movie));
        Assert.Equal(lea.Id, mark.ParticipantId);
        Assert.True(mark.Automatic);
    }

    [Fact]
    public async Task MarkProposalAsync_ReadsTheWatchedFilmsOfEveryParticipantAtOnce()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        var lea = await JoinAsync(night, Me, "Léa");
        await _kit.MarkAsync(Dune, owner: Me);
        await _kit.MarkAsync(Dune, owner: Someone);
        var movie = await ProposeAsync(night, hugo, Dune);

        await Sut(history: HistoryReadOnlyAllAtOnce(readers: 2)).MarkProposalAsync(night, movie);

        Assert.Equal(
            new[] { hugo.Id, lea.Id }.Order(),
            (await MarksOfAsync(movie)).Select(mark => mark.ParticipantId).Order());
    }

    [Fact]
    public async Task MarkProposalAsync_CountsAFilmWonAtAnEarlierNight()
    {
        await _kit.WinNightAsync(Dune, "2026-10-03", owner: Me);
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        var lea = await JoinAsync(night, Me, "Léa");
        var movie = await ProposeAsync(night, hugo, Dune);

        await Sut().MarkProposalAsync(night, movie);

        Assert.Equal(lea.Id, Assert.Single(await MarksOfAsync(movie)).ParticipantId);
    }

    [Fact]
    public async Task MarkProposalAsync_MarksTheProposerWhenTheTitleIsInTheirOwnWatchedFilms()
    {
        var night = await OpenNightAsync();
        var lea = await JoinAsync(night, Me, "Léa");
        await _kit.MarkAsync(Dune, owner: Me);
        var movie = await ProposeAsync(night, lea, Dune);

        await Sut().MarkProposalAsync(night, movie);

        Assert.Equal(lea.Id, Assert.Single(await MarksOfAsync(movie)).ParticipantId);
    }

    [Fact]
    public async Task MarkProposalAsync_LeavesOutAnotherMediaTypeWithTheSameTmdbId()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        await JoinAsync(night, Me, "Léa");
        await _kit.MarkAsync(Dune, mediaType: MovieMediaType.Tv, owner: Me);
        var movie = await ProposeAsync(night, hugo, Dune);

        await Sut().MarkProposalAsync(night, movie);

        Assert.Empty(await MarksOfAsync(movie));
    }

    [Theory]
    [InlineData(true, false)]
    [InlineData(false, true)]
    public async Task MarkProposalAsync_LeavesOutAParticipantWhoseProfileOrWatchedFilmsArePrivate(bool privateProfile, bool privateWatched)
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        await JoinAsync(night, Me, "Léa");
        await _kit.MarkAsync(Dune, owner: Me);
        await HideAsync(Me, profile: privateProfile, watched: privateWatched);
        var movie = await ProposeAsync(night, hugo, Dune);

        await Sut().MarkProposalAsync(night, movie);

        Assert.Empty(await MarksOfAsync(movie));
    }

    [Fact]
    public async Task MarkProposalAsync_LeavesOutAParticipantWithoutAnAccount()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        await JoinAsync(night, null, "Invité");
        var movie = await ProposeAsync(night, hugo, Dune);

        await Sut().MarkProposalAsync(night, movie);

        Assert.Empty(await MarksOfAsync(movie));
    }

    [Fact]
    public async Task MarkProposalAsync_MarksNothingOnceTheNightHasAWinner()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        await JoinAsync(night, Me, "Léa");
        await _kit.MarkAsync(Dune, owner: Me);
        var winner = await ProposeAsync(night, hugo, Heat);
        night = await _kit.Events.UpdateAsync(night with { Winners = TestWinners.Won(winner.Id) });
        var movie = await ProposeAsync(night, hugo, Dune);

        await Sut().MarkProposalAsync(night, movie);

        Assert.Empty(await MarksOfAsync(movie));
    }

    [Fact]
    public async Task MarkProposalAsync_KeepsAMarkAlreadySetByHandAsAManualMark()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        var lea = await JoinAsync(night, Me, "Léa");
        await _kit.MarkAsync(Dune, owner: Me);
        var movie = await ProposeAsync(night, hugo, Dune);
        await _marks.AddAsync(new SeenMark { EventId = night.Id, MovieId = movie.Id, ParticipantId = lea.Id });

        await Sut().MarkProposalAsync(night, movie);

        Assert.False(Assert.Single(await MarksOfAsync(movie)).Automatic);
    }

    [Fact]
    public async Task MarkProposalAsync_SignalsTheChangeToTheLiveFeedOnlyWhenItMarkedSomeone()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        await JoinAsync(night, Me, "Léa");
        await _kit.MarkAsync(Dune, owner: Me);
        var unseen = await ProposeAsync(night, hugo, Heat);
        var seen = await ProposeAsync(night, hugo, Dune);

        await Sut().MarkProposalAsync(night, unseen);
        var afterUnseen = (await _kit.Events.GetBySlugAsync(night.Slug))!.WriteSeq;
        await Sut().MarkProposalAsync(night, seen);
        var afterSeen = (await _kit.Events.GetBySlugAsync(night.Slug))!.WriteSeq;

        Assert.Equal(night.WriteSeq, afterUnseen);
        Assert.Equal(night.WriteSeq + 1, afterSeen);
    }

    [Fact]
    public async Task MarkProposalAsync_SwallowsAFailureSoTheProposalStands()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        var movie = await ProposeAsync(night, hugo, Dune);
        var failingUsers = new Mock<IUserRepository>();
        failingUsers
            .Setup(u => u.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new TimeoutException("users unreachable"));

        await Sut(failingUsers.Object).MarkProposalAsync(night, movie);

        Assert.Empty(await MarksOfAsync(movie));
    }

    [Fact]
    public async Task MarkNewcomerAsync_MarksTheTitlesAlreadyProposedThatAreInTheNewcomersWatchedFilms()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        var dune = await ProposeAsync(night, hugo, Dune);
        var heat = await ProposeAsync(night, hugo, Heat);
        await _kit.MarkAsync(Dune, owner: Me);
        var lea = await JoinAsync(night, Me, "Léa");

        await Sut().MarkNewcomerAsync(night, lea);

        var mark = Assert.Single(await MarksOfAsync(dune));
        Assert.Equal(lea.Id, mark.ParticipantId);
        Assert.True(mark.Automatic);
        Assert.Empty(await MarksOfAsync(heat));
    }

    [Fact]
    public async Task MarkNewcomerAsync_LeavesOutANewcomerWhoseWatchedFilmsArePrivate()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        var dune = await ProposeAsync(night, hugo, Dune);
        await _kit.MarkAsync(Dune, owner: Me);
        var lea = await JoinAsync(night, Me, "Léa");
        await HideAsync(Me, watched: true);

        await Sut().MarkNewcomerAsync(night, lea);

        Assert.Empty(await MarksOfAsync(dune));
    }

    [Fact]
    public async Task MarkNewcomerAsync_MarksNothingOnceTheNightHasAWinner()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        var dune = await ProposeAsync(night, hugo, Dune);
        night = await _kit.Events.UpdateAsync(night with { Winners = TestWinners.Won(dune.Id) });
        await _kit.MarkAsync(Dune, owner: Me);
        var lea = await JoinAsync(night, Me, "Léa");

        await Sut().MarkNewcomerAsync(night, lea);

        Assert.Empty(await MarksOfAsync(dune));
    }

    [Fact]
    public async Task MarkNewcomerAsync_SwallowsAFailureSoTheArrivalStands()
    {
        var night = await OpenNightAsync();
        var hugo = await JoinAsync(night, Someone, "Hugo");
        var dune = await ProposeAsync(night, hugo, Dune);
        var lea = await JoinAsync(night, Me, "Léa");
        var failingUsers = new Mock<IUserRepository>();
        failingUsers
            .Setup(u => u.GetByIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new TimeoutException("users unreachable"));

        await Sut(failingUsers.Object).MarkNewcomerAsync(night, lea);

        Assert.Empty(await MarksOfAsync(dune));
    }
}
