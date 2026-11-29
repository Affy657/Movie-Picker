using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence;

public abstract class FriendGroupAvailabilityPollContract
{
    private static readonly DateTimeOffset Now = new(2026, 12, 1, 12, 0, 0, TimeSpan.Zero);

    protected abstract IFriendGroupRepository Groups { get; }

    private static string NewUserId() => Guid.NewGuid().ToString("N")[..24];

    private async Task<FriendGroup> GroupAsync(string owner, params string[] members)
    {
        var group = await Groups.AddAsync(new FriendGroup
        {
            OwnerId = owner,
            Name = "Les jeudis ciné",
            CreatedAt = Now,
            UpdatedAt = Now
        });
        foreach (var member in members)
        {
            Assert.True(await Groups.AddInvitationAsync(group.Id, new FriendGroupInvitation(member, Now), FriendGroup.MaxMembers));
            Assert.True(await Groups.AcceptInvitationAsync(group.Id, new FriendGroupMember(member, Now)));
        }

        return (await Groups.FindAsync(group.Id))!;
    }

    private static AvailabilityPoll Poll(string author, string? title = "Soirée Nolan", DateTimeOffset? closesAt = null) => new()
    {
        Id = Guid.NewGuid().ToString("N"),
        AuthorUserId = author,
        Title = title,
        Slots =
        [
            new AvailabilitySlot("a1", "2026-12-05", "20:30", null),
            new AvailabilitySlot("b2", "2026-12-06", "18:00", "chez Léa"),
        ],
        CreatedAt = Now,
        ClosesAt = closesAt ?? Now.AddDays(5)
    };

    [Fact]
    public async Task OpenAvailabilityPoll_StoresEveryFieldOfThePoll()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);
        var poll = Poll(owner);

        Assert.True(await Groups.OpenAvailabilityPollAsync(group.Id, poll, Now));

        var stored = (await Groups.FindAsync(group.Id))!.AvailabilityPoll!;
        Assert.Equal(
            (poll.Id, poll.AuthorUserId, poll.Title, poll.CreatedAt, poll.ClosesAt),
            (stored.Id, stored.AuthorUserId, stored.Title, stored.CreatedAt, stored.ClosesAt));
        Assert.Equal(poll.Slots, stored.Slots);
        Assert.Empty(stored.Answers);
    }

    [Fact]
    public async Task OpenAvailabilityPoll_KeepsAMissingTitleMissing()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);

        Assert.True(await Groups.OpenAvailabilityPollAsync(group.Id, Poll(owner, title: null), Now));

        Assert.Null((await Groups.FindAsync(group.Id))!.AvailabilityPoll!.Title);
    }

    [Fact]
    public async Task OpenAvailabilityPoll_IsRefusedWhileAnotherIsOpen_ButReplacesOneWhoseSlotsAreAllPast()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);
        var first = Poll(owner, closesAt: Now.AddHours(1));
        Assert.True(await Groups.OpenAvailabilityPollAsync(group.Id, first, Now));

        Assert.False(await Groups.OpenAvailabilityPollAsync(group.Id, Poll(owner), Now));

        var second = Poll(owner);
        Assert.True(await Groups.OpenAvailabilityPollAsync(group.Id, second, Now.AddHours(1)));
        Assert.Equal(second.Id, (await Groups.FindAsync(group.Id))!.AvailabilityPoll!.Id);
    }

    [Fact]
    public async Task OpenAvailabilityPoll_OnAnUnknownGroup_StoresNothing()
    {
        Assert.False(await Groups.OpenAvailabilityPollAsync(NewUserId(), Poll(NewUserId()), Now));
    }

    [Fact]
    public async Task AnswerAvailabilityPoll_SetsReplacesAndClearsTheAnswerOfOnePersonOnOneSlot()
    {
        var owner = NewUserId();
        var member = NewUserId();
        var group = await GroupAsync(owner, member);
        var poll = Poll(owner);
        await Groups.OpenAvailabilityPollAsync(group.Id, poll, Now);

        Assert.True(await Groups.AnswerAvailabilityPollAsync(group.Id, poll.Id, member, "a1", AvailabilityChoice.Available));
        Assert.True(await Groups.AnswerAvailabilityPollAsync(group.Id, poll.Id, member, "b2", AvailabilityChoice.Unavailable));
        Assert.True(await Groups.AnswerAvailabilityPollAsync(group.Id, poll.Id, owner, "a1", AvailabilityChoice.Maybe));
        Assert.True(await Groups.AnswerAvailabilityPollAsync(group.Id, poll.Id, member, "a1", AvailabilityChoice.Maybe));
        Assert.True(await Groups.AnswerAvailabilityPollAsync(group.Id, poll.Id, member, "a1", AvailabilityChoice.Maybe));
        Assert.True(await Groups.AnswerAvailabilityPollAsync(group.Id, poll.Id, member, "b2", null));

        var answers = (await Groups.FindAsync(group.Id))!.AvailabilityPoll!.Answers;
        Assert.Equal(
            [new AvailabilityAnswer(member, "a1", AvailabilityChoice.Maybe), new AvailabilityAnswer(owner, "a1", AvailabilityChoice.Maybe)],
            answers.OrderBy(answer => answer.UserId == owner));
    }

    [Fact]
    public async Task AnswerAvailabilityPoll_ToAPollThatIsNoLongerTheGroupsOne_IsRefused()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);
        await Groups.OpenAvailabilityPollAsync(group.Id, Poll(owner), Now);

        Assert.False(await Groups.AnswerAvailabilityPollAsync(group.Id, "another-poll", owner, "a1", AvailabilityChoice.Available));
        Assert.Empty((await Groups.FindAsync(group.Id))!.AvailabilityPoll!.Answers);
    }

    [Fact]
    public async Task RetitleAvailabilityPoll_ChangesOrRemovesTheTitle_OfThatPollOnly()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);
        var poll = Poll(owner);
        await Groups.OpenAvailabilityPollAsync(group.Id, poll, Now);

        Assert.False(await Groups.RetitleAvailabilityPollAsync(group.Id, "another-poll", "Soirée Ghibli"));
        Assert.True(await Groups.RetitleAvailabilityPollAsync(group.Id, poll.Id, "Soirée Ghibli"));
        Assert.Equal("Soirée Ghibli", (await Groups.FindAsync(group.Id))!.AvailabilityPoll!.Title);

        Assert.True(await Groups.RetitleAvailabilityPollAsync(group.Id, poll.Id, null));
        Assert.Null((await Groups.FindAsync(group.Id))!.AvailabilityPoll!.Title);
    }

    [Fact]
    public async Task CloseAvailabilityPoll_RemovesThatPollOnly()
    {
        var owner = NewUserId();
        var group = await GroupAsync(owner);
        var poll = Poll(owner);
        await Groups.OpenAvailabilityPollAsync(group.Id, poll, Now);

        Assert.False(await Groups.CloseAvailabilityPollAsync(group.Id, "another-poll"));
        Assert.NotNull((await Groups.FindAsync(group.Id))!.AvailabilityPoll);

        Assert.True(await Groups.CloseAvailabilityPollAsync(group.Id, poll.Id));
        Assert.Null((await Groups.FindAsync(group.Id))!.AvailabilityPoll);
        Assert.False(await Groups.CloseAvailabilityPollAsync(group.Id, poll.Id));
    }

    [Fact]
    public async Task RemoveFromOthersGroups_ForgetsTheAnswersOfTheLeaver_AndDropsThePollsTheyOpened()
    {
        var owner = NewUserId();
        var leaver = NewUserId();
        var stayer = NewUserId();
        var answered = await GroupAsync(owner, leaver, stayer);
        var answeredPoll = Poll(owner);
        await Groups.OpenAvailabilityPollAsync(answered.Id, answeredPoll, Now);
        await Groups.AnswerAvailabilityPollAsync(answered.Id, answeredPoll.Id, leaver, "a1", AvailabilityChoice.Available);
        await Groups.AnswerAvailabilityPollAsync(answered.Id, answeredPoll.Id, stayer, "a1", AvailabilityChoice.Maybe);
        var opened = await GroupAsync(owner, leaver);
        await Groups.OpenAvailabilityPollAsync(opened.Id, Poll(leaver), Now);
        var untouched = await GroupAsync(owner, stayer);
        await Groups.OpenAvailabilityPollAsync(untouched.Id, Poll(stayer), Now);

        await Groups.RemoveFromOthersGroupsAsync(leaver);

        Assert.Equal(
            [new AvailabilityAnswer(stayer, "a1", AvailabilityChoice.Maybe)],
            (await Groups.FindAsync(answered.Id))!.AvailabilityPoll!.Answers);
        Assert.Null((await Groups.FindAsync(opened.Id))!.AvailabilityPoll);
        Assert.NotNull((await Groups.FindAsync(untouched.Id))!.AvailabilityPoll);
    }
}
