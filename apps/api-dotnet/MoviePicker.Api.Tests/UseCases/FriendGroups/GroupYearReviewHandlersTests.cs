using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;
using static MoviePicker.Api.Tests.UseCases.FriendGroups.FriendGroupTestKit;

namespace MoviePicker.Api.Tests.UseCases.FriendGroups;

public sealed class GroupYearReviewHandlersTests : FriendGroupTestBase
{
    private const int Year = 2026;

    private readonly Dictionary<(string Night, string User), string> _participantIds = [];

    private async Task<string> GroupWithANightAsync(bool heldByTheGroup = true)
    {
        var group = await SharedGroupAsync(Member);
        var night = await Kit.Events.AddAsync(new Event
        {
            Title = "Jeudi",
            Date = "2026-11-19",
            Time = "21:00",
            Slug = "jeudi",
            CreatorUserId = Owner,
            GroupId = heldByTheGroup ? group.Id : null,
            CreatedAt = Start,
            UpdatedAt = Start
        });
        foreach (var userId in new[] { Owner, Member })
        {
            var participant = await Kit.Participants.AddAsync(new Participant { EventId = night.Id, Pseudo = userId, UserId = userId });
            _participantIds[(night.Id, userId)] = participant.Id;
        }
        var movie = await Kit.Movies.InsertAsync(new Movie
        {
            EventId = night.Id,
            ParticipantId = _participantIds[(night.Id, Member)],
            TmdbId = 42,
            Title = "Past Lives",
            Year = "2023",
            CreatedAt = Start
        });
        await Kit.Ratings.UpsertAsync(new MovieRating { EventId = night.Id, MovieId = movie.Id, ParticipantId = _participantIds[(night.Id, Owner)], Value = 9 });
        await Kit.Events.UpdateAsync(night with
        {
            Winners = [new EventWinner { MovieId = movie.Id, PickedAt = Start, RuntimeMinutes = 106 }],
            ClosedAt = Start
        });
        return group.Id;
    }

    private void OpenDecember() => Kit.Clock.Advance(new DateTimeOffset(2026, 12, 10, 12, 0, 0, TimeSpan.Zero) - Kit.Clock.Now);

    private void SettleTheYear() => Kit.Clock.Advance(new DateTimeOffset(2027, 1, 3, 9, 0, 0, TimeSpan.Zero) - Kit.Clock.Now);

    [Fact]
    public async Task Get_GivesAMemberTheReviewOfTheYear()
    {
        var groupId = await GroupWithANightAsync();
        OpenDecember();

        var review = await Kit.YearReviewHandler().HandleAsync(Member, groupId, Year);

        Assert.Equal("Les cinéphiles", review.GroupName);
        Assert.Equal(1, review.NightCount);
        Assert.Equal(106, review.RuntimeMinutes);
        Assert.Equal("Past Lives", review.Films.Single().Title);
        Assert.Equal([(Member, 1)], review.TopProposers.Select(p => (p.UserId!, p.WinningCount)));
        Assert.Equal("Sam", review.TopProposers[0].DisplayName);
        Assert.Null(review.ShareSlug);
    }

    [Fact]
    public async Task Get_HidesTheReviewFromSomeoneOutsideTheGroup()
    {
        var groupId = await GroupWithANightAsync();
        OpenDecember();

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => Kit.YearReviewHandler().HandleAsync(Stranger, groupId, Year));

        Assert.Equal(ErrorCodes.GroupNotFound, ex.Reason);
    }

    [Fact]
    public async Task Get_RefusesTheReviewBeforeDecember()
    {
        var groupId = await GroupWithANightAsync();

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => Kit.YearReviewHandler().HandleAsync(Member, groupId, Year));

        Assert.Equal(ErrorCodes.YearReviewNotFound, ex.Reason);
    }

    [Fact]
    public async Task Share_CreatesOneLinkPerYearThatAnyMemberCanReuse()
    {
        var groupId = await GroupWithANightAsync();
        OpenDecember();

        var first = await Kit.ShareYearReviewHandler().HandleAsync(Owner, groupId, Year);
        var second = await Kit.ShareYearReviewHandler().HandleAsync(Member, groupId, Year);
        var review = await Kit.YearReviewHandler().HandleAsync(Member, groupId, Year);

        Assert.Equal(first.Slug, second.Slug);
        Assert.Equal(first.Slug, review.ShareSlug);
    }

    [Fact]
    public async Task Share_RefusesSomeoneOutsideTheGroup()
    {
        var groupId = await GroupWithANightAsync();
        OpenDecember();

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => Kit.ShareYearReviewHandler().HandleAsync(Stranger, groupId, Year));

        Assert.Equal(ErrorCodes.GroupNotFound, ex.Reason);
    }

    [Fact]
    public async Task Share_RefusesAYearThatIsNotOpen()
    {
        var groupId = await GroupWithANightAsync();

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => Kit.ShareYearReviewHandler().HandleAsync(Owner, groupId, Year));

        Assert.Equal(ErrorCodes.YearReviewNotFound, ex.Reason);
    }

    [Fact]
    public async Task GetShared_ShowsTheReviewWithoutAccountIds()
    {
        var groupId = await GroupWithANightAsync();
        OpenDecember();
        var share = await Kit.ShareYearReviewHandler().HandleAsync(Owner, groupId, Year);

        var review = await Kit.SharedYearReviewHandler().HandleAsync(share.Slug);

        Assert.Equal(Year, review.Year);
        Assert.Equal(1, review.FilmCount);
        Assert.All(review.Members, person => Assert.Null(person.UserId));
        Assert.All(review.TopProposers, person => Assert.Null(person.UserId));
        Assert.NotEmpty(review.Regulars);
        Assert.All(review.Regulars, person => Assert.Null(person.UserId));
        Assert.Equal(["Léa", "Sam"], review.Members.Select(person => person.DisplayName));
        Assert.Null(review.ShareSlug);
    }

    [Fact]
    public async Task TheReview_LeavesOutTheNightsHeldOutsideTheGroup_ForMembersAndThePublic()
    {
        var groupId = await GroupWithANightAsync(heldByTheGroup: false);
        OpenDecember();
        var share = await Kit.ShareYearReviewHandler().HandleAsync(Owner, groupId, Year);

        var forMembers = await Kit.YearReviewHandler().HandleAsync(Member, groupId, Year);
        var forThePublic = await Kit.SharedYearReviewHandler().HandleAsync(share.Slug);

        Assert.Equal(0, forMembers.FilmCount);
        Assert.Equal(0, forThePublic.FilmCount);
        Assert.Empty(forThePublic.Films);
        Assert.Empty(forThePublic.TopProposers);
    }

    [Fact]
    public async Task StopSharing_TurnsTheLinkOff()
    {
        var groupId = await GroupWithANightAsync();
        OpenDecember();
        var share = await Kit.ShareYearReviewHandler().HandleAsync(Owner, groupId, Year);

        await Kit.StopSharingYearReviewHandler().HandleAsync(Member, groupId, Year);

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => Kit.SharedYearReviewHandler().HandleAsync(share.Slug));
        Assert.Equal(ErrorCodes.YearReviewNotFound, ex.Reason);
        Assert.Null((await Kit.YearReviewHandler().HandleAsync(Member, groupId, Year)).ShareSlug);
    }

    [Fact]
    public async Task StopSharing_RefusesSomeoneOutsideTheGroup()
    {
        var groupId = await GroupWithANightAsync();
        OpenDecember();
        await Kit.ShareYearReviewHandler().HandleAsync(Owner, groupId, Year);

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => Kit.StopSharingYearReviewHandler().HandleAsync(Stranger, groupId, Year));

        Assert.Equal(ErrorCodes.GroupNotFound, ex.Reason);
    }

    [Fact]
    public async Task GetShared_RefusesAnUnknownLink()
    {
        var ex = await Assert.ThrowsAsync<NotFoundException>(() => Kit.SharedYearReviewHandler().HandleAsync("inconnu"));

        Assert.Equal(ErrorCodes.YearReviewNotFound, ex.Reason);
    }

    [Fact]
    public async Task Get_OnceTheYearIsOver_KeepsTheReviewOfTheFirstRead_ForMembersAndTheSharedLink()
    {
        var groupId = await GroupWithANightAsync();
        SettleTheYear();
        var share = await Kit.ShareYearReviewHandler().HandleAsync(Owner, groupId, Year);
        await Kit.YearReviewHandler().HandleAsync(Member, groupId, Year);

        var night = Assert.Single(await Kit.Events.ListLatestHeldByGroupIdAsync(groupId, Kit.Clock.Now, 10));
        await Kit.Events.DeleteAsync(night.Id);
        await Kit.PersonAsync(Member, "Samuel");
        var review = await Kit.YearReviewHandler().HandleAsync(Owner, groupId, Year);
        var shared = await Kit.SharedYearReviewHandler().HandleAsync(share.Slug);

        Assert.Equal(1, review.NightCount);
        Assert.Equal(["Past Lives"], review.Films.Select(film => film.Title));
        Assert.Equal(share.Slug, review.ShareSlug);
        Assert.Equal("Samuel", review.TopProposers[0].DisplayName);
        Assert.Equal(1, shared.FilmCount);
        Assert.Contains("Samuel", shared.Members.Select(member => member.DisplayName));
        Assert.All(shared.Members, member => Assert.Null(member.UserId));
    }

    [Fact]
    public async Task ListYears_GivesTheYearsOfTheNightsHeldByTheGroup()
    {
        var groupId = await GroupWithANightAsync();
        OpenDecember();

        var years = await Kit.YearReviewYearsHandler().HandleAsync(Member, groupId);

        Assert.Equal([Year], years.Years);
    }

    [Fact]
    public async Task ListYears_LeavesOutANightNotHeldByTheGroup()
    {
        var groupId = await GroupWithANightAsync(heldByTheGroup: false);
        OpenDecember();

        Assert.Empty((await Kit.YearReviewYearsHandler().HandleAsync(Member, groupId)).Years);
    }

    [Fact]
    public async Task ListYears_RefusesAStranger()
    {
        var groupId = await GroupWithANightAsync();
        OpenDecember();

        var ex = await Assert.ThrowsAsync<NotFoundException>(() => Kit.YearReviewYearsHandler().HandleAsync(Stranger, groupId));

        Assert.Equal(ErrorCodes.GroupNotFound, ex.Reason);
    }

    [Fact]
    public async Task DeletingTheGroup_ForgetsItsFrozenReviews()
    {
        var groupId = await GroupWithANightAsync();
        SettleTheYear();
        await Kit.YearReviewHandler().HandleAsync(Member, groupId, Year);

        await Kit.DeleteHandler().HandleAsync(Owner, groupId);

        Assert.Empty(await Kit.YearReviewSnapshots.ListFrozenSubjectIdsAsync(YearReviewSubject.Group, Year));
    }
}
