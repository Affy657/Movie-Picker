using Microsoft.Extensions.Logging.Abstractions;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.YearReviews;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Tests.UseCases.FriendGroups;
using Xunit;
using static MoviePicker.Api.Tests.UseCases.FriendGroups.FriendGroupTestKit;

namespace MoviePicker.Api.Tests.UseCases.YearReviews;

public sealed class YearReviewFreezePassTests : FriendGroupTestBase
{
    private const int Year = 2026;

    private YearReviewFreezePass Pass() => new(
        Kit.Events,
        Kit.Participants,
        Kit.Groups,
        Kit.YearReviewSnapshots,
        new GetPersonalYearReviewHandler(Kit.YearReviewNights(), Kit.Users, new FrozenYearReviews(Kit.YearReviewSnapshots, Kit.Users), Kit.Clock),
        Kit.YearReviewReader(),
        Kit.Clock,
        NullLogger<YearReviewFreezePass>.Instance);

    private async Task<string> GroupNightAsync(string date)
    {
        var group = await SharedGroupAsync(Member);
        var night = await Kit.Events.AddAsync(new Event
        {
            Title = "Jeudi",
            Date = date,
            Time = "21:00",
            Slug = "jeudi",
            CreatorUserId = Owner,
            GroupId = group.Id,
            CreatedAt = Start,
            UpdatedAt = Start
        });
        var seats = new Dictionary<string, string>();
        foreach (var userId in new[] { Owner, Member })
            seats[userId] = (await Kit.Participants.AddAsync(new Participant { EventId = night.Id, Pseudo = userId, UserId = userId })).Id;
        var movie = await Kit.Movies.InsertAsync(new Movie
        {
            EventId = night.Id,
            ParticipantId = seats[Member],
            TmdbId = 42,
            Title = "Past Lives",
            Year = "2023",
            CreatedAt = Start
        });
        await Kit.Events.UpdateAsync(night with
        {
            Winners = [new EventWinner { MovieId = movie.Id, PickedAt = Start, RuntimeMinutes = 106 }],
            ClosedAt = Start
        });
        return group.Id;
    }

    private void At(int year, int month, int day) =>
        Kit.Clock.Advance(new DateTimeOffset(year, month, day, 8, 0, 0, TimeSpan.Zero) - Kit.Clock.Now);

    [Fact]
    public async Task InJanuary_FreezesTheReviewOfEveryAccountAndGroupOfLastYear_Once()
    {
        var groupId = await GroupNightAsync("2026-12-17");
        At(2027, 1, 1);

        var frozen = await Pass().RunAsync();
        var again = await Pass().RunAsync();

        Assert.Equal(3, frozen);
        Assert.Equal(0, again);
        Assert.Equal([Member, Owner], (await Kit.YearReviewSnapshots.ListFrozenSubjectIdsAsync(YearReviewSubject.Personal, Year)).Order());
        Assert.Equal([groupId], await Kit.YearReviewSnapshots.ListFrozenSubjectIdsAsync(YearReviewSubject.Group, Year));
    }

    [Fact]
    public async Task OutsideJanuary_FreezesNothing()
    {
        await GroupNightAsync("2026-11-19");
        At(2026, 12, 20);

        Assert.Equal(0, await Pass().RunAsync());
        Assert.Empty(await Kit.YearReviewSnapshots.ListFrozenSubjectIdsAsync(YearReviewSubject.Personal, Year));
    }

    [Fact]
    public async Task InJanuary_WithoutANightLastYear_FreezesNothing()
    {
        await GroupNightAsync("2025-11-19");
        At(2027, 1, 5);

        Assert.Equal(0, await Pass().RunAsync());
    }

    [Fact]
    public async Task InJanuary_SkipsAGroupThatNoLongerExists()
    {
        var groupId = await GroupNightAsync("2026-12-10");
        await Kit.DeleteHandler().HandleAsync(Owner, groupId);
        var night = Assert.Single(await Kit.Events.ListWithWinnerEndingBetweenAsync(Start.AddYears(-1), Start.AddYears(1)));
        await Kit.Events.UpdateAsync(night with { GroupId = groupId });
        At(2027, 1, 1);

        Assert.Equal(2, await Pass().RunAsync());
        Assert.Empty(await Kit.YearReviewSnapshots.ListFrozenSubjectIdsAsync(YearReviewSubject.Group, Year));
    }
}
