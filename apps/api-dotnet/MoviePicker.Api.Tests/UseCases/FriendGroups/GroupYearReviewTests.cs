using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.FriendGroups;

public sealed class GroupYearReviewTests
{
    private const string GroupId = "group-1";
    private const string Lea = "user-lea";
    private const string Hugo = "user-hugo";
    private const string Sarah = "user-sarah";
    private const string Outsider = "user-outsider";

    private static readonly DateTimeOffset Now = new(2026, 12, 10, 12, 0, 0, TimeSpan.Zero);

    private readonly List<Event> _nights = [];
    private readonly List<Participant> _participants = [];
    private readonly List<Movie> _movies = [];
    private readonly List<MovieRating> _ratings = [];

    private static readonly FriendGroup Group = new()
    {
        Id = GroupId,
        OwnerId = Lea,
        Name = "Jeudis ciné",
        Members = [new FriendGroupMember(Hugo, Now), new FriendGroupMember(Sarah, Now)]
    };

    private static readonly Dictionary<string, User> People = new()
    {
        [Lea] = new User { Id = Lea, DisplayName = "Léa Martin", AvatarId = "a-lea" },
        [Hugo] = new User { Id = Hugo, DisplayName = "Hugo", AvatarId = "a-hugo" },
        [Sarah] = new User { Id = Sarah, DisplayName = "Sarah", AvatarId = "a-sarah" }
    };

    private sealed record Night(Event Event, Dictionary<string, Participant> By);

    private Night AddNight(string id, string date, string? groupId, string host, params string[] guests)
    {
        var night = new Event { Id = id, Date = date, Time = "20:00", GroupId = groupId, CreatorUserId = host, ClosedAt = Now.AddDays(-1) };
        var by = new Dictionary<string, Participant>();
        foreach (var user in guests.Prepend(host))
        {
            var participant = new Participant { Id = $"{id}-{user}", EventId = id, UserId = user, Pseudo = Pseudo(user) };
            _participants.Add(participant);
            by[user] = participant;
        }
        _nights.Add(night);
        return new Night(night, by);
    }

    private static string Pseudo(string user) => user.Replace("user-", string.Empty, StringComparison.Ordinal);

    private Movie Win(Night night, string proposer, string title, int? runtime = null, params int[] ratings)
    {
        var movie = new Movie
        {
            Id = $"{night.Event.Id}-{title}",
            EventId = night.Event.Id,
            ParticipantId = night.By[proposer].Id,
            TmdbId = title.Length,
            Title = title,
            Year = "2024",
            PosterPath = $"/{title}.jpg"
        };
        _movies.Add(movie);
        var index = _nights.FindIndex(n => n.Id == night.Event.Id);
        var winner = new EventWinner { MovieId = movie.Id, PickedAt = Now.AddDays(-2), RuntimeMinutes = runtime };
        _nights[index] = _nights[index] with { Winners = [.. _nights[index].Winners, winner] };
        for (var i = 0; i < ratings.Length; i++)
            _ratings.Add(new MovieRating { Id = $"{movie.Id}-r{i}", EventId = night.Event.Id, MovieId = movie.Id, ParticipantId = $"rater-{i}", Value = ratings[i] });
        return movie;
    }

    private GroupYearReviewResponse Build(int year = 2026, YearReviewAudience audience = YearReviewAudience.Members) =>
        GroupYearReview.Build(new GroupYearReviewData(Group, year, Now, _nights, _participants, _movies, _ratings, People, audience));

    [Fact]
    public void IsOpen_StartsOnTheFirstOfDecember()
    {
        Assert.False(GroupYearReview.IsOpen(2026, new DateTimeOffset(2026, 11, 30, 23, 0, 0, TimeSpan.Zero)));
        Assert.True(GroupYearReview.IsOpen(2026, new DateTimeOffset(2026, 12, 1, 0, 0, 0, TimeSpan.Zero)));
        Assert.True(GroupYearReview.IsOpen(2025, new DateTimeOffset(2026, 6, 1, 0, 0, 0, TimeSpan.Zero)));
        Assert.False(GroupYearReview.IsOpen(2027, Now));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(-1)]
    [InlineData(10000)]
    [InlineData(int.MaxValue)]
    public void IsOpen_IsClosedForAYearOutsideTheCalendar(int year) =>
        Assert.False(GroupYearReview.IsOpen(year, Now));

    [Fact]
    public void Build_CountsTheNightsOfTheYearHeldByTheGroupOrByTwoMembers()
    {
        Win(AddNight("group-night", "2026-03-12", GroupId, Lea), Lea, "Solo du groupe");
        Win(AddNight("two-members", "2026-04-02", null, Hugo, Sarah, Outsider), Hugo, "Entre amis");
        Win(AddNight("one-member", "2026-05-07", null, Lea, Outsider), Lea, "Ailleurs");
        Win(AddNight("last-year", "2025-12-20", GroupId, Lea, Hugo), Lea, "Trop tôt");
        AddNight("no-winner", "2026-06-11", GroupId, Lea, Hugo);

        var review = Build();

        Assert.Equal(2, review.NightCount);
        Assert.Equal(["Solo du groupe", "Entre amis"], review.Films.Select(f => f.Title));
    }

    [Fact]
    public void Build_KeepsOnlyTheNightsOfTheGroupForThePublic()
    {
        Win(AddNight("group-night", "2026-03-12", GroupId, Lea, Hugo), Lea, "Solo du groupe", 100, 8, 6);
        Win(AddNight("two-members", "2026-04-02", null, Hugo, Sarah, Outsider), Hugo, "Entre amis", 120, 9, 2, 5);

        var review = Build(audience: YearReviewAudience.Public);

        Assert.Equal(1, review.NightCount);
        Assert.Equal(["Solo du groupe"], review.Films.Select(f => f.Title));
        Assert.Equal(100, review.RuntimeMinutes);
        Assert.Equal([Lea], review.TopProposers.Select(p => p.UserId));
        Assert.Null(review.MostDivisive);
        Assert.Equal([(Lea, 1), (Hugo, 1)], review.Regulars.Select(p => (p.UserId!, p.NightCount)));
    }

    [Fact]
    public void Build_LeavesOutANightThatIsNotOverYet()
    {
        var night = AddNight("tonight", "2026-12-10", GroupId, Lea, Hugo);
        Win(night, Lea, "Ce soir");
        var index = _nights.FindIndex(n => n.Id == "tonight");
        _nights[index] = _nights[index] with { ClosedAt = null, Time = "12:30" };

        Assert.Equal(0, Build().NightCount);
    }

    [Fact]
    public void Build_CountsEveryWinnerAndAddsUpTheKnownRuntimes()
    {
        var double_ = AddNight("double", "2026-02-05", GroupId, Lea, Hugo);
        Win(double_, Lea, "Premier", 120);
        Win(double_, Hugo, "Second");
        Win(AddNight("single", "2026-01-15", GroupId, Lea, Hugo), Hugo, "Avant", 95);

        var review = Build();

        Assert.Equal(2, review.NightCount);
        Assert.Equal(3, review.FilmCount);
        Assert.Equal(215, review.RuntimeMinutes);
        Assert.Equal(["Avant", "Premier", "Second"], review.Films.Select(f => f.Title));
        Assert.Equal("2026-01-15", review.Films[0].NightDate);
        Assert.Equal("/Avant.jpg", review.Films[0].PosterPath);
    }

    [Fact]
    public void Build_HasNoRuntimeWhenNoWinnerKnowsIt()
    {
        Win(AddNight("n", "2026-02-05", GroupId, Lea, Hugo), Lea, "Sans durée");

        Assert.Null(Build().RuntimeMinutes);
    }

    [Fact]
    public void Build_PicksTheBestAndWorstAverageRatings()
    {
        Win(AddNight("a", "2026-03-13", GroupId, Lea, Hugo), Lea, "Past Lives", null, 9, 8, 9);
        Win(AddNight("b", "2026-10-09", GroupId, Lea, Hugo), Hugo, "Megalopolis", null, 3, 4, 2);
        Win(AddNight("c", "2026-11-06", GroupId, Lea, Hugo), Lea, "Moyen", null, 6, 6);

        var review = Build();

        Assert.Equal("Past Lives", review.Best?.Title);
        Assert.Equal(8.67, review.Best?.AverageRating);
        Assert.Equal(3, review.Best?.RatingCount);
        Assert.Equal("lea", review.Best?.ProposerName);
        Assert.Equal("Megalopolis", review.Worst?.Title);
        Assert.Equal(3.0, review.Worst?.AverageRating);
    }

    [Fact]
    public void Build_NeedsTwoRatedFilmsForTheBestAndWorst()
    {
        Win(AddNight("a", "2026-03-13", GroupId, Lea, Hugo), Lea, "Seul noté", null, 7);
        Win(AddNight("b", "2026-04-13", GroupId, Lea, Hugo), Lea, "Pas noté");

        var review = Build();

        Assert.Null(review.Best);
        Assert.Null(review.Worst);
    }

    [Fact]
    public void Build_BreaksATieOnTheBestNoteByTheMostRatings()
    {
        Win(AddNight("a", "2026-03-13", GroupId, Lea, Hugo), Lea, "Deux notes", null, 8, 8);
        Win(AddNight("b", "2026-04-13", GroupId, Lea, Hugo), Lea, "Trois notes", null, 8, 8, 8);
        Win(AddNight("c", "2026-05-13", GroupId, Lea, Hugo), Lea, "Bas", null, 2, 2);

        Assert.Equal("Trois notes", Build().Best?.Title);
    }

    [Fact]
    public void Build_RanksTheMembersWhoseProposalsWonTheMost()
    {
        Win(AddNight("a", "2026-01-08", GroupId, Lea, Hugo, Sarah), Lea, "Un");
        Win(AddNight("b", "2026-02-08", GroupId, Lea, Hugo, Sarah), Hugo, "Deux");
        Win(AddNight("c", "2026-03-08", GroupId, Lea, Hugo, Sarah), Lea, "Trois");
        Win(AddNight("d", "2026-04-08", null, Hugo, Sarah, Outsider), Outsider, "Invité");

        var review = Build();

        Assert.Equal([(Lea, 2), (Hugo, 1)], review.TopProposers.Select(p => (p.UserId!, p.WinningCount)));
        Assert.Equal("Léa Martin", review.TopProposers[0].DisplayName);
        Assert.Equal("a-lea", review.TopProposers[0].AvatarId);
    }

    [Fact]
    public void Build_KeepsTheProposerOfAnAnonymousNightSecret()
    {
        var night = AddNight("anon", "2026-01-08", GroupId, Lea, Hugo);
        var index = _nights.FindIndex(n => n.Id == "anon");
        _nights[index] = _nights[index] with { Config = new EventConfig { AnonymousProposals = true } };
        Win(night, Lea, "Secret", null, 5, 6);

        var review = Build();

        Assert.Empty(review.TopProposers);
        Assert.Null(review.Films[0].ProposerName);
        Assert.Equal(1, review.FilmCount);
    }

    [Fact]
    public void Build_FindsTheFilmWithTheWidestGapBetweenItsRatings()
    {
        Win(AddNight("a", "2026-01-08", GroupId, Lea, Hugo), Lea, "Consensus", null, 7, 8, 7);
        Win(AddNight("b", "2026-11-06", GroupId, Lea, Hugo), Hugo, "The Substance", null, 2, 9, 6, 5);
        Win(AddNight("c", "2026-02-08", GroupId, Lea, Hugo), Lea, "Deux notes", null, 1, 10);

        var split = Build().MostDivisive;

        Assert.Equal("The Substance", split?.Film.Title);
        Assert.Equal([2, 5, 6, 9], split?.Ratings);
    }

    [Fact]
    public void Build_HasNoDivisiveFilmWhenEveryoneRoughlyAgreed()
    {
        Win(AddNight("a", "2026-01-08", GroupId, Lea, Hugo), Lea, "Consensus", null, 6, 8, 7);

        Assert.Null(Build().MostDivisive);
    }

    [Fact]
    public void Build_ListsTheGroupMembers()
    {
        var review = Build();

        Assert.Equal("Jeudis ciné", review.GroupName);
        Assert.Equal(2026, review.Year);
        Assert.Equal([Lea, Hugo, Sarah], review.Members.Select(m => m.UserId));
        Assert.Equal(0, review.NightCount);
        Assert.Empty(review.Films);
    }

    [Fact]
    public void Build_ListsTheBestLikedFilmsEveryoneAgreedOn()
    {
        Win(AddNight("a", "2026-01-08", GroupId, Lea, Hugo), Lea, "Dune", null, 9, 8, 9);
        Win(AddNight("b", "2026-02-08", GroupId, Lea, Hugo), Hugo, "Past Lives", null, 8, 8, 7, 8);
        Win(AddNight("c", "2026-03-08", GroupId, Lea, Hugo), Lea, "Paddington", null, 10, 9, 10);
        Win(AddNight("d", "2026-04-08", GroupId, Lea, Hugo), Lea, "Limite", null, 7, 7, 7);
        Win(AddNight("e", "2026-05-08", GroupId, Lea, Hugo), Lea, "Flop", null, 2, 3, 2);
        Win(AddNight("f", "2026-06-08", GroupId, Lea, Hugo), Lea, "Deux notes", null, 9, 9);
        Win(AddNight("g", "2026-07-08", GroupId, Lea, Hugo), Lea, "Divise", null, 9, 6, 8);
        Win(AddNight("h", "2026-08-08", GroupId, Lea, Hugo), Lea, "Bof", null, 7, 6, 7);

        var agreed = Build().Agreed;

        Assert.Equal(["Paddington", "Dune", "Past Lives"], agreed.Select(f => f.Title));
        Assert.Equal(9.67, agreed[0].AverageRating);
    }

    [Fact]
    public void Build_HasNoAgreedFilmWhenNoneHasThreeCloseRatings()
    {
        Win(AddNight("a", "2026-01-08", GroupId, Lea, Hugo), Lea, "Deux notes", null, 9, 9);
        Win(AddNight("b", "2026-02-08", GroupId, Lea, Hugo), Lea, "Divise", null, 9, 6, 8);

        Assert.Empty(Build().Agreed);
    }

    [Fact]
    public void Build_RanksTheMembersByTheNightsTheyCameTo()
    {
        Win(AddNight("a", "2026-01-08", GroupId, Sarah, Hugo, Lea), Sarah, "Un");
        Win(AddNight("b", "2026-02-08", GroupId, Hugo, Lea, Outsider), Hugo, "Deux");
        Win(AddNight("c", "2026-03-08", null, Lea, Hugo), Lea, "Trois");
        Win(AddNight("d", "2026-04-08", null, Sarah, Outsider), Sarah, "Hors bilan");
        AddNight("e", "2026-05-08", GroupId, Sarah, Lea);

        var review = Build();

        Assert.Equal([(Lea, 3), (Hugo, 3), (Sarah, 1)], review.Regulars.Select(p => (p.UserId!, p.NightCount)));
        Assert.Equal("Léa Martin", review.Regulars[0].DisplayName);
        Assert.Equal("a-lea", review.Regulars[0].AvatarId);
    }

    [Fact]
    public void Build_GivesEachFilmTheGenresOfTheMovie()
    {
        var movie = Win(AddNight("a", "2026-01-08", GroupId, Lea, Hugo), Lea, "Alien");
        _movies[_movies.IndexOf(movie)] = movie with { GenreIds = [27, 878] };

        Assert.Equal([27, 878], Build().Films[0].GenreIds);
    }
}
