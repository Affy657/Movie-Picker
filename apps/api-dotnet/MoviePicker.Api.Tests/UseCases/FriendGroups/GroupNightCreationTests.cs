using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.CreateEvent;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.FriendGroups;

public sealed class GroupNightCreationTests : FriendGroupTestBase
{
    private readonly InMemoryEventRepository _events = new();
    private readonly InMemoryParticipantRepository _participants = new();
    private readonly Mock<IGroupNightAnnouncer> _announcer = new();
    private readonly GroupNightAnnouncement _announcement = new(new FriendGroup { Id = "announced", OwnerId = "owner", Name = "Annonce" }, ["owner"], null);
    private readonly QueuedNotification _queuedAnnouncement = new()
    {
        EventId = "announced",
        Inbox = new UserNotification { Type = UserNotificationType.GroupNight },
        Push = new PushMessage("title", "body"),
        CreatedAt = FriendGroupTestKit.Start,
        AvailableAt = FriendGroupTestKit.Start
    };

    public GroupNightCreationTests()
    {
        _announcer
            .Setup(a => a.PrepareAsync(It.IsAny<FriendGroup>(), It.IsAny<string>(), It.IsAny<Event?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(_announcement);
        _announcer
            .Setup(a => a.QueueAsync(_announcement, It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(_queuedAnnouncement);
    }

    private CreateEventHandler Handler() => new(
        _events,
        Kit.Users,
        _participants,
        Kit.Groups,
        _announcer.Object,
        new InMemoryUnitOfWork(),
        NullLogger<CreateEventHandler>.Instance,
        Kit.Clock);

    private static CreateEventRequest Night(string? groupId) => new()
    {
        Title = "Jeudi ciné",
        Date = "2026-11-26",
        Time = "21:00",
        GroupId = groupId
    };

    [Fact]
    public async Task AMemberCreatingANightForTheGroup_AttachesItAndAnnouncesItToTheGroup()
    {
        var group = await SharedGroupAsync(FriendGroupTestKit.Member);

        var created = await Handler().HandleAsync(Night(group.Id), FriendGroupTestKit.Member);

        var stored = await _events.GetBySlugAsync(created.Slug);
        Assert.Equal(group.Id, stored!.GroupId);
        _announcer.Verify(
            a => a.PrepareAsync(
                It.Is<FriendGroup>(g => g.Id == group.Id),
                FriendGroupTestKit.Member,
                null,
                It.IsAny<CancellationToken>()),
            Times.Once);
        _announcer.Verify(
            a => a.QueueAsync(_announcement, It.Is<Event>(e => e.Id == stored.Id), It.IsAny<CancellationToken>()),
            Times.Once);
        _announcer.Verify(a => a.SendAsync(_queuedAnnouncement), Times.Once);
    }

    [Fact]
    public async Task ANightForAGroupTheCreatorIsNotIn_IsRefusedAsAnUnknownGroup_AndNothingIsCreated()
    {
        var group = await SharedGroupAsync(FriendGroupTestKit.Member);

        var ex = await Assert.ThrowsAsync<NotFoundException>(
            () => Handler().HandleAsync(Night(group.Id), FriendGroupTestKit.Stranger));

        Assert.Equal(ErrorCodes.GroupNotFound, ex.Reason);
        Assert.Empty(await _events.ListAllByCreatorUserIdAsync(FriendGroupTestKit.Stranger));
        AssertNothingAnnounced();
    }

    [Fact]
    public async Task ANightWithoutGroup_StaysOutOfEveryGroup_AndIsAnnouncedToNobody()
    {
        await SharedGroupAsync(FriendGroupTestKit.Member);

        var created = await Handler().HandleAsync(Night(null), FriendGroupTestKit.Owner);

        Assert.Null((await _events.GetBySlugAsync(created.Slug))!.GroupId);
        AssertNothingAnnounced();
    }

    private async Task<(string GroupId, string PollId)> PollAsync()
    {
        var group = await SharedGroupAsync(FriendGroupTestKit.Member, FriendGroupTestKit.Invitee);
        var poll = await Kit.OpenPollHandler().HandleAsync(
            FriendGroupTestKit.Member,
            group.Id,
            new OpenGroupAvailabilityPollRequest
            {
                Slots = [new() { Date = "2026-11-26", Time = "21:00" }, new() { Date = "2026-11-27", Time = "21:00" }]
            });
        return (group.Id, poll.Id);
    }

    private static CreateEventRequest Kept(string? groupId, string pollId) => new()
    {
        Title = "Jeudi ciné",
        Date = "2026-11-26",
        Time = "21:00",
        GroupId = groupId,
        AvailabilityPollId = pollId
    };

    [Fact]
    public async Task TheAuthorKeepingASlot_CreatesTheNight_AndClosesThePoll()
    {
        var (groupId, pollId) = await PollAsync();

        var created = await Handler().HandleAsync(Kept(groupId, pollId), FriendGroupTestKit.Member);

        Assert.Equal(groupId, (await _events.GetBySlugAsync(created.Slug))!.GroupId);
        Assert.Null((await Kit.Groups.FindAsync(groupId))!.AvailabilityPoll);
    }

    [Fact]
    public async Task SomeoneWhoDoesNotDecideThePoll_CannotKeepASlot_AndNothingIsCreated()
    {
        var (groupId, pollId) = await PollAsync();

        var ex = await Assert.ThrowsAsync<ForbiddenException>(
            () => Handler().HandleAsync(Kept(groupId, pollId), FriendGroupTestKit.Invitee));

        Assert.Equal(ErrorCodes.AvailabilityPollDecisionReserved, ex.Reason);
        Assert.Empty(await _events.ListAllByCreatorUserIdAsync(FriendGroupTestKit.Invitee));
        Assert.NotNull((await Kit.Groups.FindAsync(groupId))!.AvailabilityPoll);
    }

    [Fact]
    public async Task KeepingASlotOfAPollThatClosed_IsRefused()
    {
        var (groupId, pollId) = await PollAsync();
        await Kit.ClosePollHandler().HandleAsync(FriendGroupTestKit.Member, groupId, pollId);

        var closed = await Assert.ThrowsAsync<NotFoundException>(
            () => Handler().HandleAsync(Kept(groupId, pollId), FriendGroupTestKit.Member));
        var groupless = await Assert.ThrowsAsync<NotFoundException>(
            () => Handler().HandleAsync(Kept(null, pollId), FriendGroupTestKit.Member));

        Assert.Equal(ErrorCodes.AvailabilityPollNotFound, closed.Reason);
        Assert.Equal(ErrorCodes.AvailabilityPollNotFound, groupless.Reason);
    }

    private void AssertNothingAnnounced() =>
        _announcer.Verify(
            a => a.PrepareAsync(It.IsAny<FriendGroup>(), It.IsAny<string>(), It.IsAny<Event?>(), It.IsAny<CancellationToken>()),
            Times.Never);
}
