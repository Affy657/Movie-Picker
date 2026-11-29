using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.FriendGroups;

public sealed class GroupAvailabilityPollTests : FriendGroupTestBase
{
    private static GroupAvailabilitySlotRequest Slot(string date, string time, string? note = null) =>
        new() { Date = date, Time = time, Note = note };

    private static OpenGroupAvailabilityPollRequest Request(string? title = "Soirée Nolan", params GroupAvailabilitySlotRequest[] slots) => new()
    {
        Title = title,
        Slots = slots.Length > 0
            ? slots
            : [Slot("2026-11-21", "18:00", "chez Léa"), Slot("2026-11-20", "20:30"), Slot("2026-11-26", "21:00")]
    };

    private async Task<(string GroupId, GroupAvailabilityPollResponse Poll)> OpenedAsync(string author = FriendGroupTestKit.Member)
    {
        var group = await SharedGroupAsync(FriendGroupTestKit.Member, FriendGroupTestKit.Invitee);
        var poll = await Kit.OpenPollHandler().HandleAsync(author, group.Id, Request());
        return (group.Id, poll);
    }

    [Fact]
    public async Task AMemberOpensAPoll_WithItsSlotsInStartOrder_AndEveryOtherMemberIsTold()
    {
        var (groupId, poll) = await OpenedAsync();

        Assert.Equal("Soirée Nolan", poll.Title);
        Assert.Equal(FriendGroupTestKit.Member, poll.AuthorId);
        Assert.True(poll.CanDecide);
        Assert.Equal(
            [("2026-11-20", "20:30", (string?)null), ("2026-11-21", "18:00", "chez Léa"), ("2026-11-26", "21:00", null)],
            poll.Slots.Select(slot => (slot.Date, slot.Time, slot.Note)));
        Assert.Equal(3, poll.Slots.Select(slot => slot.Id).Distinct().Count());
        Assert.All(poll.Slots, slot => Assert.Empty(slot.Answers));
        Assert.Equal(new DateTimeOffset(2026, 11, 26, 20, 0, 0, TimeSpan.Zero), poll.ClosesAt);

        foreach (var told in new[] { FriendGroupTestKit.Owner, FriendGroupTestKit.Invitee })
        {
            var notice = Assert.Single(await Kit.Notifications.ListByUserIdAsync(told));
            Assert.Equal((UserNotificationType.GroupPoll, groupId, "Les cinéphiles", "Sam"), (notice.Type, notice.GroupId, notice.GroupName, notice.ActorDisplayName));
        }

        Assert.Empty(await Kit.Notifications.ListByUserIdAsync(FriendGroupTestKit.Member));
        Assert.Empty(await Kit.Notifications.ListByUserIdAsync(FriendGroupTestKit.Stranger));
    }

    [Fact]
    public async Task APollPastTheDailyAnnouncementsOfItsAuthor_StillOpens_ButTellsNobody()
    {
        var group = await SharedGroupAsync(FriendGroupTestKit.Member);
        Kit.Quota.Allows = false;

        var poll = await Kit.OpenPollHandler().HandleAsync(FriendGroupTestKit.Member, group.Id, Request());

        Assert.NotNull((await Kit.Groups.FindAsync(group.Id))!.AvailabilityPoll);
        Assert.Equal(poll.Id, (await Kit.Groups.FindAsync(group.Id))!.AvailabilityPoll!.Id);
        Assert.Empty(await Kit.Notifications.ListByUserIdAsync(FriendGroupTestKit.Owner));
        var call = Assert.Single(Kit.Quota.Calls);
        Assert.Equal($"{FriendGroupTestKit.Member}|{group.Id}", call.Subject);
    }

    [Fact]
    public async Task TheTitleAndTheNotes_AreTrimmed_AndBlankOnesAreDropped()
    {
        var group = await SharedGroupAsync();

        var poll = await Kit.OpenPollHandler().HandleAsync(
            FriendGroupTestKit.Owner,
            group.Id,
            Request("   ", Slot("2026-11-20", "20:30", "  chez Sam  "), Slot("2026-11-21", "20:30", "   ")));

        Assert.Null(poll.Title);
        Assert.Equal(["chez Sam", null], poll.Slots.Select(slot => slot.Note));
    }

    [Theory]
    [InlineData(1)]
    [InlineData(7)]
    public async Task FewerThanTwoOrMoreThanSixSlots_AreRefused(int count)
    {
        var group = await SharedGroupAsync();
        var slots = Enumerable.Range(1, count).Select(day => Slot($"2026-11-{20 + day}", "20:30")).ToArray();

        var ex = await Assert.ThrowsAsync<BadRequestException>(
            () => Kit.OpenPollHandler().HandleAsync(FriendGroupTestKit.Owner, group.Id, Request(slots: slots)));

        Assert.Equal(ErrorCodes.AvailabilityPollSlotCount, ex.Reason);
        Assert.Null((await Kit.Groups.FindAsync(group.Id))!.AvailabilityPoll);
    }

    [Fact]
    public async Task ASlotThatAlreadyStarted_IsRefused()
    {
        var group = await SharedGroupAsync();

        var ex = await Assert.ThrowsAsync<BadRequestException>(
            () => Kit.OpenPollHandler().HandleAsync(
                FriendGroupTestKit.Owner,
                group.Id,
                Request(slots: [Slot("2026-11-13", "20:30"), Slot("2026-11-20", "20:30")])));

        Assert.Equal(ErrorCodes.AvailabilityPollSlotStarted, ex.Reason);
    }

    [Fact]
    public async Task TheSameSlotTwice_IsRefused()
    {
        var group = await SharedGroupAsync();

        var ex = await Assert.ThrowsAsync<BadRequestException>(
            () => Kit.OpenPollHandler().HandleAsync(
                FriendGroupTestKit.Owner,
                group.Id,
                Request(slots: [Slot("2026-11-20", "20:30", "chez Léa"), Slot("2026-11-20", "20:30", "chez Sam")])));

        Assert.Equal(ErrorCodes.AvailabilityPollSlotDuplicate, ex.Reason);
    }

    [Fact]
    public async Task ATitleOrANoteTooLong_IsRefused()
    {
        var group = await SharedGroupAsync();
        var tooLong = new string('a', AvailabilityPoll.MaxTitleLength + 1);

        var title = await Assert.ThrowsAsync<BadRequestException>(
            () => Kit.OpenPollHandler().HandleAsync(FriendGroupTestKit.Owner, group.Id, Request(tooLong)));
        var note = await Assert.ThrowsAsync<BadRequestException>(
            () => Kit.OpenPollHandler().HandleAsync(
                FriendGroupTestKit.Owner,
                group.Id,
                Request(slots: [Slot("2026-11-20", "20:30", tooLong), Slot("2026-11-21", "20:30")])));

        Assert.Equal(ErrorCodes.AvailabilityPollTitleTooLong, title.Reason);
        Assert.Equal(ErrorCodes.AvailabilityPollNoteTooLong, note.Reason);
    }

    [Fact]
    public async Task ASecondPollWhileOneIsOpen_IsRefused_ButOneCanFollowAPollWhoseSlotsAllStarted()
    {
        var (groupId, first) = await OpenedAsync();

        var ex = await Assert.ThrowsAsync<ConflictException>(
            () => Kit.OpenPollHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, Request()));
        Assert.Equal(ErrorCodes.AvailabilityPollAlreadyOpen, ex.Reason);

        Kit.Clock.Advance(TimeSpan.FromDays(14));
        var next = await Kit.OpenPollHandler().HandleAsync(
            FriendGroupTestKit.Owner,
            groupId,
            Request(slots: [Slot("2026-12-04", "20:30"), Slot("2026-12-05", "20:30")]));
        Assert.NotEqual(first.Id, next.Id);
    }

    [Fact]
    public async Task SomeoneOutsideTheGroup_CannotOpenAPoll()
    {
        var group = await SharedGroupAsync(FriendGroupTestKit.Member);

        var ex = await Assert.ThrowsAsync<NotFoundException>(
            () => Kit.OpenPollHandler().HandleAsync(FriendGroupTestKit.Stranger, group.Id, Request()));

        Assert.Equal(ErrorCodes.GroupNotFound, ex.Reason);
    }

    [Fact]
    public async Task AMemberAnswers_ChangesTheAnswer_ThenTakesItBack()
    {
        var (groupId, poll) = await OpenedAsync();
        var slot = poll.Slots[0].Id;

        await Kit.AnswerPollHandler().HandleAsync(FriendGroupTestKit.Invitee, groupId, poll.Id, slot, AvailabilityChoice.Available);
        var changed = await Kit.AnswerPollHandler().HandleAsync(FriendGroupTestKit.Invitee, groupId, poll.Id, slot, AvailabilityChoice.Maybe);
        var answer = Assert.Single(changed.Slots[0].Answers);
        Assert.Equal((FriendGroupTestKit.Invitee, AvailabilityChoice.Maybe), (answer.UserId, answer.Choice));
        Assert.False(changed.CanDecide);

        var cleared = await Kit.AnswerPollHandler().HandleAsync(FriendGroupTestKit.Invitee, groupId, poll.Id, slot, null);
        Assert.Empty(cleared.Slots[0].Answers);
    }

    [Fact]
    public async Task AnsweringASlotThatStarted_IsRefused()
    {
        var (groupId, poll) = await OpenedAsync();
        Kit.Clock.Advance(TimeSpan.FromDays(7));

        var ex = await Assert.ThrowsAsync<BadRequestException>(
            () => Kit.AnswerPollHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, poll.Id, poll.Slots[0].Id, AvailabilityChoice.Available));

        Assert.Equal(ErrorCodes.AvailabilityPollSlotStarted, ex.Reason);
    }

    [Fact]
    public async Task AnsweringAnUnknownSlotOrAPollThatClosed_IsRefused()
    {
        var (groupId, poll) = await OpenedAsync();

        var slot = await Assert.ThrowsAsync<NotFoundException>(
            () => Kit.AnswerPollHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, poll.Id, "nope", AvailabilityChoice.Available));
        Assert.Equal(ErrorCodes.AvailabilityPollSlotNotFound, slot.Reason);

        await Kit.ClosePollHandler().HandleAsync(FriendGroupTestKit.Member, groupId, poll.Id);
        var closed = await Assert.ThrowsAsync<NotFoundException>(
            () => Kit.AnswerPollHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, poll.Id, poll.Slots[0].Id, AvailabilityChoice.Available));
        Assert.Equal(ErrorCodes.AvailabilityPollNotFound, closed.Reason);
    }

    [Fact]
    public async Task TheAuthorRenamesAndCancelsThePoll_AnotherMemberCannot()
    {
        var (groupId, poll) = await OpenedAsync();

        var forbidden = await Assert.ThrowsAsync<ForbiddenException>(
            () => Kit.UpdatePollHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, poll.Id, new UpdateGroupAvailabilityPollRequest { Title = "Ghibli" }));
        Assert.Equal(ErrorCodes.AvailabilityPollDecisionReserved, forbidden.Reason);
        await Assert.ThrowsAsync<ForbiddenException>(
            () => Kit.ClosePollHandler().HandleAsync(FriendGroupTestKit.Invitee, groupId, poll.Id));

        var renamed = await Kit.UpdatePollHandler().HandleAsync(
            FriendGroupTestKit.Member, groupId, poll.Id, new UpdateGroupAvailabilityPollRequest { Title = " Soirée Ghibli " });
        Assert.Equal("Soirée Ghibli", renamed.Title);

        await Kit.ClosePollHandler().HandleAsync(FriendGroupTestKit.Member, groupId, poll.Id);
        Assert.Null((await Kit.Groups.FindAsync(groupId))!.AvailabilityPoll);
    }

    [Fact]
    public async Task OnceTheAuthorLeft_TheOwnerDecides()
    {
        var (groupId, poll) = await OpenedAsync();
        await Kit.LeaveHandler().HandleAsync(FriendGroupTestKit.Member, groupId);

        var seen = await Kit.GetHandler().HandleAsync(FriendGroupTestKit.Owner, groupId);
        Assert.True(seen.AvailabilityPoll!.CanDecide);

        await Kit.ClosePollHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, poll.Id);
        Assert.Null((await Kit.Groups.FindAsync(groupId))!.AvailabilityPoll);
    }

    [Fact]
    public async Task TheGroupPage_ShowsTheOpenPoll_WithTheAnswersOfItsCurrentMembersOnly()
    {
        var (groupId, poll) = await OpenedAsync();
        var slot = poll.Slots[0].Id;
        await Kit.AnswerPollHandler().HandleAsync(FriendGroupTestKit.Invitee, groupId, poll.Id, slot, AvailabilityChoice.Unavailable);
        await Kit.AnswerPollHandler().HandleAsync(FriendGroupTestKit.Owner, groupId, poll.Id, slot, AvailabilityChoice.Available);
        await Kit.LeaveHandler().HandleAsync(FriendGroupTestKit.Invitee, groupId);

        var seen = (await Kit.GetHandler().HandleAsync(FriendGroupTestKit.Owner, groupId)).AvailabilityPoll!;

        Assert.Equal(poll.Id, seen.Id);
        Assert.False(seen.CanDecide);
        var answer = Assert.Single(seen.Slots[0].Answers);
        Assert.Equal((FriendGroupTestKit.Owner, AvailabilityChoice.Available), (answer.UserId, answer.Choice));
        Assert.All(seen.Slots, slot => Assert.False(slot.HasStarted));
    }

    [Fact]
    public async Task TheGroupPage_MarksTheSlotsThatStarted_AndDropsThePollOnceTheyAllDid()
    {
        var (groupId, _) = await OpenedAsync();

        Kit.Clock.Advance(TimeSpan.FromDays(8));
        var partly = (await Kit.GetHandler().HandleAsync(FriendGroupTestKit.Owner, groupId)).AvailabilityPoll!;
        Assert.Equal([true, true, false], partly.Slots.Select(slot => slot.HasStarted));

        Kit.Clock.Advance(TimeSpan.FromDays(7));
        Assert.Null((await Kit.GetHandler().HandleAsync(FriendGroupTestKit.Owner, groupId)).AvailabilityPoll);
    }
}
