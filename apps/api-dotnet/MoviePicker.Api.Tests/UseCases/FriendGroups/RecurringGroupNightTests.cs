using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.RecurringEvents;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.FriendGroups;

public sealed class RecurringGroupNightTests : FriendGroupTestBase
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

    public RecurringGroupNightTests()
    {
        _announcer
            .Setup(a => a.PrepareAsync(It.IsAny<FriendGroup>(), It.IsAny<string>(), It.IsAny<Event?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(_announcement);
        _announcer
            .Setup(a => a.QueueAsync(_announcement, It.IsAny<Event>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(_queuedAnnouncement);
    }

    private RecurringEventPass Pass() => new(
        _events,
        _participants,
        Kit.Users,
        Kit.Groups,
        _announcer.Object,
        new InMemoryUnitOfWork(),
        Kit.Clock,
        NullLogger<RecurringEventPass>.Instance);

    private Task<Event> ClosedWeeklyNightAsync(string hostId, string groupId) =>
        _events.AddAsync(new Event
        {
            Title = "Jeudi ciné",
            Date = "2026-11-12",
            Time = "21:00",
            Slug = "jeudi-cine-12",
            CreatorUserId = hostId,
            GroupId = groupId,
            Recurrence = RecurrenceFrequency.Weekly,
            ClosedAt = FriendGroupTestKit.Start.AddHours(-1),
            CreatedAt = FriendGroupTestKit.Start.AddDays(-7),
            UpdatedAt = FriendGroupTestKit.Start.AddDays(-7)
        });

    private async Task<Event> NextOccurrenceOfAsync(Event parent)
    {
        var reloaded = await _events.GetBySlugAsync(parent.Slug);
        return Assert.Single(await _events.ListByIdsAsync([reloaded!.NextOccurrenceEventId!]));
    }

    [Fact]
    public async Task TheNextOccurrence_StaysInTheGroup_AndIsAnnouncedToIt()
    {
        var group = await SharedGroupAsync(FriendGroupTestKit.Member);
        var parent = await ClosedWeeklyNightAsync(FriendGroupTestKit.Member, group.Id);

        var result = await Pass().RunAsync();

        Assert.Equal(1, result.Created);
        var next = await NextOccurrenceOfAsync(parent);
        Assert.Equal("2026-11-19", next.Date);
        Assert.Equal(group.Id, next.GroupId);
        _announcer.Verify(
            a => a.PrepareAsync(
                It.Is<FriendGroup>(g => g.Id == group.Id),
                FriendGroupTestKit.Member,
                null,
                It.IsAny<CancellationToken>()),
            Times.Once);
        _announcer.Verify(
            a => a.QueueAsync(_announcement, It.Is<Event>(e => e.Id == next.Id), It.IsAny<CancellationToken>()),
            Times.Once);
        _announcer.Verify(a => a.SendAsync(_queuedAnnouncement), Times.Once);
    }

    [Fact]
    public async Task TheNextOccurrence_LeavesTheGroup_WhenItsHostIsNoLongerInIt()
    {
        var group = await SharedGroupAsync(FriendGroupTestKit.Member);
        var parent = await ClosedWeeklyNightAsync(FriendGroupTestKit.Member, group.Id);
        await Kit.LeaveHandler().HandleAsync(FriendGroupTestKit.Member, group.Id);

        await Pass().RunAsync();

        Assert.Null((await NextOccurrenceOfAsync(parent)).GroupId);
        AssertNothingAnnounced();
    }

    private void AssertNothingAnnounced() =>
        _announcer.Verify(
            a => a.PrepareAsync(It.IsAny<FriendGroup>(), It.IsAny<string>(), It.IsAny<Event?>(), It.IsAny<CancellationToken>()),
            Times.Never);
}
