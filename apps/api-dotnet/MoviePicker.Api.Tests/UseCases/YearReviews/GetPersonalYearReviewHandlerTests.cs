using MoviePicker.Api.Application.UseCases.YearReviews;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.UseCases.FriendGroups;
using Xunit;
using static MoviePicker.Api.Tests.UseCases.FriendGroups.FriendGroupTestKit;

namespace MoviePicker.Api.Tests.UseCases.YearReviews;

public sealed class GetPersonalYearReviewHandlerTests
{
    private const int Year = 2026;
    private const string OctoberNight = "2026-10-15";
    private const string FirstNight = "premier";

    private readonly FriendGroupTestKit _kit = new();

    private GetPersonalYearReviewHandler Handler() =>
        new(new YearReviewNightsReader(_kit.Events, _kit.Participants, _kit.Movies, _kit.Ratings), _kit.Users, _kit.Clock);

    private async Task PeopleAsync()
    {
        await _kit.PersonAsync(Owner, "Léa");
        await _kit.PersonAsync(Member, "Sam");
        await _kit.PersonAsync(Stranger, "Intrus");
    }

    private async Task NightAsync(string slug, string date, int ownerRating, int memberRating)
    {
        var night = await _kit.Events.AddAsync(new Event
        {
            Title = slug,
            Date = date,
            Time = "21:00",
            Slug = slug,
            CreatorUserId = Owner,
            CreatedAt = Start,
            UpdatedAt = Start
        });
        var participantIds = new Dictionary<string, string>();
        foreach (var userId in new[] { Owner, Member })
        {
            var participant = await _kit.Participants.AddAsync(new Participant { EventId = night.Id, Pseudo = userId, UserId = userId });
            participantIds[userId] = participant.Id;
        }
        var movie = await _kit.Movies.InsertAsync(new Movie
        {
            EventId = night.Id,
            ParticipantId = participantIds[Member],
            TmdbId = 42,
            Title = $"Film {slug}",
            Year = "2023",
            CreatedAt = Start
        });
        await _kit.Ratings.UpsertAsync(new MovieRating { EventId = night.Id, MovieId = movie.Id, ParticipantId = participantIds[Owner], Value = ownerRating });
        await _kit.Ratings.UpsertAsync(new MovieRating { EventId = night.Id, MovieId = movie.Id, ParticipantId = participantIds[Member], Value = memberRating });
        await _kit.Events.UpdateAsync(night with
        {
            Winners = [new EventWinner { MovieId = movie.Id, PickedAt = Start, RuntimeMinutes = 100 }],
            ClosedAt = Start
        });
    }

    private void OpenDecember() => _kit.Clock.Advance(new DateTimeOffset(2026, 12, 10, 12, 0, 0, TimeSpan.Zero) - _kit.Clock.Now);

    [Fact]
    public async Task Get_GivesTheAccountItsReviewOfTheYear()
    {
        await PeopleAsync();
        await NightAsync(FirstNight, OctoberNight, 9, 5);
        await NightAsync("second", "2026-11-12", 3, 4);
        await NightAsync("l-an-dernier", "2025-11-12", 10, 10);
        OpenDecember();

        var review = await Handler().HandleAsync(Owner, Year);

        Assert.Equal(Year, review.Year);
        Assert.Equal("Léa", review.Me.DisplayName);
        Assert.Equal(2, review.NightCount);
        Assert.Equal(200, review.RuntimeMinutes);
        Assert.Equal(["Film premier", "Film second"], review.Films.Select(film => film.Title));
        Assert.Equal(("Film premier", 9), (review.Best?.Film.Title, review.Best?.Rating));
        Assert.Equal(("Film second", 3), (review.Worst?.Film.Title, review.Worst?.Rating));
        Assert.Equal([(Member, 2)], review.Companions.Select(companion => (companion.UserId!, companion.NightCount)));
        Assert.Equal("Sam", review.Companions[0].DisplayName);
    }

    [Fact]
    public async Task Get_GivesAnEmptyReviewToAnAccountWithoutNights()
    {
        await PeopleAsync();
        await NightAsync(FirstNight, OctoberNight, 9, 5);
        OpenDecember();

        var review = await Handler().HandleAsync(Stranger, Year);

        Assert.Equal(0, review.NightCount);
        Assert.Empty(review.Films);
        Assert.Empty(review.Companions);
        Assert.Null(review.Best);
        Assert.Null(review.Contrarian);
    }

    [Fact]
    public async Task Get_RefusesTheReviewBeforeDecember()
    {
        await PeopleAsync();
        await NightAsync(FirstNight, OctoberNight, 9, 5);

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => Handler().HandleAsync(Owner, Year));

        Assert.Equal(ErrorCodes.YearReviewNotFound, ex.Reason);
    }
}
