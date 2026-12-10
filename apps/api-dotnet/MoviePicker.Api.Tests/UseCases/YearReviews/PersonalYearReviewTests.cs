using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.UseCases.YearReviews;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.YearReviews;

public sealed class PersonalYearReviewTests
{
    private const string Lea = "user-lea";
    private const string Hugo = "user-hugo";
    private const string Sarah = "user-sarah";
    private const string Nina = "user-nina";
    private const string Theo = "user-theo";
    private const string Zoe = "user-zoe";
    private const string Gone = "user-gone";
    private const string Guest = "guest";
    private const string Megalopolis = "Megalopolis";
    private const string PastLives = "Past Lives";
    private const string January = "2026-01-08";
    private const string March = "2026-03-13";
    private const string April = "2026-04-13";
    private const string Recent = "Récent";

    private static readonly DateTimeOffset Now = new(2026, 12, 10, 12, 0, 0, TimeSpan.Zero);

    private readonly List<Event> _nights = [];
    private readonly List<Participant> _participants = [];
    private readonly List<Movie> _movies = [];
    private readonly List<MovieRating> _ratings = [];

    private static readonly Dictionary<string, User> People = new()
    {
        [Lea] = new User { Id = Lea, DisplayName = "Léa Martin", AvatarId = "a-lea" },
        [Hugo] = new User { Id = Hugo, DisplayName = "Hugo", AvatarId = "a-hugo" },
        [Sarah] = new User { Id = Sarah, DisplayName = "Sarah" },
        [Nina] = new User { Id = Nina, DisplayName = "Nina" },
        [Theo] = new User { Id = Theo, DisplayName = "Théo" },
        [Zoe] = new User { Id = Zoe, DisplayName = "Zoé" }
    };

    private sealed record Night(Event Event, Dictionary<string, Participant> By);

    private Night AddNight(string id, string date, params string?[] people)
    {
        var night = new Event { Id = id, Date = date, Time = "20:00", ClosedAt = Now.AddDays(-1) };
        var by = new Dictionary<string, Participant>();
        foreach (var (user, index) in people.Select((user, index) => (user, index)))
        {
            var participant = new Participant { Id = $"{id}-p{index}", EventId = id, UserId = user, Pseudo = user ?? Guest };
            _participants.Add(participant);
            by[user ?? $"{Guest}{index}"] = participant;
        }
        _nights.Add(night);
        return new Night(night, by);
    }

    private Movie Win(Night night, string proposer, string title, int? runtime = null)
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
        return movie;
    }

    private void Rate(Night night, Movie movie, params (string Rater, int Value)[] ratings)
    {
        foreach (var (rater, value) in ratings)
        {
            _ratings.Add(new MovieRating
            {
                Id = $"{movie.Id}-{rater}",
                EventId = night.Event.Id,
                MovieId = movie.Id,
                ParticipantId = night.By[rater].Id,
                Value = value
            });
        }
    }

    private Movie RatedWin(string id, string date, string title, int mine, params int[] others)
    {
        var guests = others.Select((_, index) => (string?)null).ToArray();
        var night = AddNight(id, date, [Lea, .. guests]);
        var movie = Win(night, Lea, title);
        Rate(night, movie, [(Lea, mine), .. others.Select((value, index) => ($"{Guest}{index + 1}", value))]);
        return movie;
    }

    private PersonalYearReviewResponse Build(int year = 2026) =>
        PersonalYearReview.Build(new PersonalYearReviewData(
            Lea, year, Now, new YearReviewNights(_nights, _participants, _movies, _ratings), People));

    [Fact]
    public void Build_CountsTheFinishedNightsOfTheYearTheAccountTookPartIn()
    {
        Win(AddNight("mine", "2026-03-12", Lea, Hugo), Hugo, "Avec Léa", 100);
        Win(AddNight("solo-host", January, Lea), Lea, "Seule", 90);
        Win(AddNight("without-me", "2026-04-02", Hugo, Sarah), Hugo, "Sans Léa");
        Win(AddNight("last-year", "2025-12-20", Lea, Hugo), Lea, "Trop tôt");
        AddNight("no-winner", "2026-06-11", Lea, Hugo);

        var review = Build();

        Assert.Equal(2026, review.Year);
        Assert.Equal(2, review.NightCount);
        Assert.Equal(2, review.FilmCount);
        Assert.Equal(190, review.RuntimeMinutes);
        Assert.Equal(["Seule", "Avec Léa"], review.Films.Select(f => f.Title));
        Assert.Equal(Hugo, review.Films[1].ProposerName);
    }

    [Fact]
    public void Build_LeavesOutANightThatIsNotOverYet()
    {
        Win(AddNight("tonight", "2026-12-10", Lea, Hugo), Lea, "Ce soir");
        var index = _nights.FindIndex(n => n.Id == "tonight");
        _nights[index] = _nights[index] with { ClosedAt = null, Time = "12:30" };

        Assert.Equal(0, Build().NightCount);
    }

    [Fact]
    public void Build_PresentsTheAccount()
    {
        var review = Build();

        Assert.Equal((Lea, "Léa Martin", "a-lea"), (review.Me.UserId, review.Me.DisplayName, review.Me.AvatarId));
        Assert.Empty(review.Films);
        Assert.Null(review.RuntimeMinutes);
        Assert.Empty(review.Companions);
    }

    [Fact]
    public void Build_KeepsTheProposerOfAnAnonymousNightSecret()
    {
        var night = AddNight("anon", January, Lea, Hugo);
        var index = _nights.FindIndex(n => n.Id == "anon");
        _nights[index] = _nights[index] with { Config = new EventConfig { AnonymousProposals = true } };
        Win(night, Hugo, "Secret");

        Assert.Null(Build().Films.Single().ProposerName);
    }

    [Fact]
    public void Build_AveragesEveryRatingOfAFilm()
    {
        var movie = RatedWin("a", March, PastLives, 9, 8, 6);

        var film = Build().Films.Single();

        Assert.Equal(movie.Id, film.MovieId);
        Assert.Equal(7.67, film.AverageRating);
        Assert.Equal(3, film.RatingCount);
    }

    [Fact]
    public void Build_PicksTheBestAndWorstByTheAccountsOwnRating()
    {
        RatedWin("a", March, PastLives, 9, 4, 4);
        RatedWin("b", "2026-10-09", Megalopolis, 2, 9, 9);
        RatedWin("c", "2026-11-06", "Moyen", 6, 6);

        var review = Build();

        Assert.Equal((PastLives, 9), (review.Best?.Film.Title, review.Best?.Rating));
        Assert.Equal((Megalopolis, 2), (review.Worst?.Film.Title, review.Worst?.Rating));
        Assert.Equal(5.67, review.Best?.Film.AverageRating);
    }

    [Fact]
    public void Build_LeavesOutTheFilmsTheAccountDidNotRate()
    {
        RatedWin("a", March, PastLives, 7);
        var night = AddNight("b", April, Lea, Hugo);
        Rate(night, Win(night, Hugo, "Noté par Hugo"), (Hugo, 10));
        var other = AddNight("c", "2026-05-13", Lea, Hugo);
        Rate(other, Win(other, Hugo, "Raté par Hugo"), (Hugo, 1));

        var review = Build();

        Assert.Null(review.Best);
        Assert.Null(review.Worst);
    }

    [Fact]
    public void Build_NeedsTwoFilmsRatedByTheAccountForTheBestAndWorst()
    {
        RatedWin("a", March, "Seul noté", 8);
        Win(AddNight("b", April, Lea), Lea, "Pas noté");

        var review = Build();

        Assert.Null(review.Best);
        Assert.Null(review.Worst);
    }

    [Fact]
    public void Build_BreaksATieOnTheAccountsRatingByWhatTheOthersThought()
    {
        RatedWin("a", "2026-01-13", "Aimé des autres", 8, 9, 9);
        RatedWin("b", "2026-02-13", "Boudé des autres", 4, 3);
        RatedWin("c", March, "Personne d'autre", 8);
        RatedWin("d", April, "Tiède", 4, 6);

        var review = Build();

        Assert.Equal("Aimé des autres", review.Best?.Film.Title);
        Assert.Equal("Boudé des autres", review.Worst?.Film.Title);
    }

    [Fact]
    public void Build_BreaksAFullTieByTheMostRecentNight()
    {
        RatedWin("a", "2026-01-13", "Ancien", 7, 5);
        RatedWin("b", "2026-02-13", Recent, 7, 5);
        RatedWin("c", March, "Déçu", 2);

        var review = Build();

        Assert.Equal(Recent, review.Best?.Film.Title);
        Assert.Equal("Déçu", review.Worst?.Film.Title);
    }

    [Fact]
    public void Build_LeavesOutTheBestAndWorstWhenEveryFilmGotTheSameRating()
    {
        RatedWin("a", "2026-01-13", "Aimé des autres", 8, 9, 9);
        RatedWin("b", "2026-02-13", "Boudé des autres", 8, 3);

        var review = Build();

        Assert.Null(review.Best);
        Assert.Null(review.Worst);
    }

    [Fact]
    public void Build_FindsTheFilmWhereTheAccountDisagreedTheMostWithTheOthers()
    {
        RatedWin("a", January, "Petit écart", 9, 5, 5);
        RatedWin("b", "2026-02-08", "The Substance", 9, 2, 3, 4);
        RatedWin("c", "2026-03-08", "En phase", 4, 4, 5);

        var contrarian = Build().Contrarian;

        Assert.Equal("The Substance", contrarian?.Film.Title);
        Assert.Equal(9, contrarian?.Rating);
        Assert.Equal(3.0, contrarian?.OthersAverage);
    }

    [Fact]
    public void Build_RoundsTheOthersAverageOfTheContrarianFilm()
    {
        RatedWin("a", January, "Seul contre tous", 1, 8, 8, 9);

        Assert.Equal(8.33, Build().Contrarian?.OthersAverage);
    }

    [Fact]
    public void Build_NeedsTwoOtherRatingsForAContrarianFilm()
    {
        RatedWin("a", January, "Un seul avis", 1, 10);

        Assert.Null(Build().Contrarian);
    }

    [Fact]
    public void Build_NeedsAGapOfThreeForAContrarianFilm()
    {
        RatedWin("a", January, "Presque", 8, 6, 5);

        Assert.Null(Build().Contrarian);
    }

    [Fact]
    public void Build_KeepsAGapOfExactlyThreeForAContrarianFilm()
    {
        RatedWin("a", January, "Tout juste", 8, 5, 5);

        Assert.Equal("Tout juste", Build().Contrarian?.Film.Title);
    }

    [Fact]
    public void Build_RanksTheAccountsTheNightsWereSharedWith()
    {
        Win(AddNight("a", January, Lea, Hugo, Sarah, null), Lea, "Un");
        Win(AddNight("b", "2026-02-08", Hugo, Lea, Sarah), Hugo, "Deux");
        Win(AddNight("c", "2026-03-08", Lea, Hugo), Lea, "Trois");
        Win(AddNight("d", "2026-04-08", Lea, Zoe, Theo, Nina), Lea, "Quatre");
        Win(AddNight("e", "2026-05-08", Hugo, Nina), Hugo, "Sans Léa");

        var companions = Build().Companions;

        Assert.Equal([(Hugo, 3), (Sarah, 2), (Nina, 1), (Theo, 1)], companions.Select(c => (c.UserId!, c.NightCount)));
        Assert.Equal("a-hugo", companions[0].AvatarId);
        Assert.Equal("Hugo", companions[0].DisplayName);
    }

    [Fact]
    public void Build_CountsACompanionOncePerNight_AndLeavesOutADeletedAccount()
    {
        var night = AddNight("a", January, Lea, Hugo, Gone);
        _participants.Add(new Participant { Id = "a-again", EventId = "a", UserId = Hugo, Pseudo = "Hugo bis" });
        Win(night, Lea, "Un");

        var companions = Build().Companions;

        Assert.Equal([(Hugo, 1)], companions.Select(c => (c.UserId!, c.NightCount)));
    }
}
