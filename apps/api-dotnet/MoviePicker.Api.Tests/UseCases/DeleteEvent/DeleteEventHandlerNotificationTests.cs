using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.DeleteEvent;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.DeleteEvent;

public sealed class DeleteEventHandlerNotificationTests
{
    private readonly Mock<IEventRepository> _eventRepo = new();
    private readonly Mock<IParticipantRepository> _participantRepo = new();
    private readonly Mock<IMovieRepository> _movieRepo = new();
    private readonly Mock<IVoteRepository> _voteRepo = new();
    private readonly Mock<ISeenMarkRepository> _seenMarkRepo = new();
    private readonly Mock<IUserRepository> _userRepo = new();
    private readonly Mock<IPushSubscriptionRepository> _pushSubRepo = new();
    private readonly Mock<IPushNotificationSender> _pushSender = new();
    private readonly Mock<IUserNotificationRepository> _notifications = new();
    private readonly InMemoryNotificationOutboxRepository _outbox = new();
    private readonly DeleteEventHandler _sut;

    public DeleteEventHandlerNotificationTests()
    {
        _eventRepo.Setup(r => r.GetBySlugAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new Event
            {
                Id = "evt1",
                Title = "Soirée",
                Date = TestDates.Upcoming,
                Time = "20:00",
                Slug = "soiree",
                CreatorUserId = "creator",
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });
        _eventRepo.Setup(r => r.DeleteAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(true);
        _voteRepo.Setup(r => r.DeleteByEventIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(0L);
        _seenMarkRepo.Setup(r => r.DeleteByEventIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(0L);
        _movieRepo.Setup(r => r.DeleteByEventIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(0L);
        _participantRepo.Setup(r => r.DeleteByEventIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(0L);

        var ratingRepo = new Mock<IMovieRatingRepository>();
        ratingRepo.Setup(r => r.DeleteByEventIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>())).ReturnsAsync(0L);

        _sut = new DeleteEventHandler(
            _eventRepo.Object, _participantRepo.Object, _movieRepo.Object, _voteRepo.Object,
            _seenMarkRepo.Object, ratingRepo.Object, new Mock<IMovieReactionRepository>().Object, _notifications.Object,
            _outbox,
            TestAudienceNotifier.Over(_participantRepo.Object, _userRepo.Object, _pushSubRepo.Object, _pushSender.Object, _notifications.Object, _outbox),
            new InMemoryUnitOfWork(),
            NullLogger<DeleteEventHandler>.Instance,
            TimeProvider.System);
    }

    private void Participants(params string[] userIds) =>
        _participantRepo.Setup(r => r.ListByEventIdAsync("evt1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(userIds.Select((u, i) => new Participant
            {
                Id = $"p{i}",
                EventId = "evt1",
                Pseudo = $"P{i}",
                UserId = u,
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            }).ToList());

    [Fact]
    public async Task HandleAsync_NotifiableParticipant_SendsPushAndInbox()
    {
        Participants("u2");
        _userRepo.Setup(r => r.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([new() { Id = "u2", NotificationPreferences = new Dictionary<UserNotificationType, bool> { [UserNotificationType.EventDeleted] = true } }]);
        _pushSubRepo.Setup(r => r.ListByUserIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([new() { Id = "s1", UserId = "u2", Endpoint = "https://push/x", P256dh = "k", Auth = "a" }]);

        await _sut.HandleAsync("creator", "evt1");

        _pushSender.Verify(
            s => s.SendAsync(It.Is<PushSubscription>(x => x.UserId == "u2"), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()),
            Times.Once);
        _notifications.Verify(
            n => n.AddAsync(It.Is<UserNotification>(u => u.UserId == "u2" && u.Type == UserNotificationType.EventDeleted), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_DropsWhatTheNightStillHadToSay_ButSendsItsCancellation()
    {
        Participants("u2");
        _userRepo.Setup(r => r.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([new() { Id = "u2", NotificationPreferences = new Dictionary<UserNotificationType, bool> { [UserNotificationType.EventDeleted] = true, [UserNotificationType.MovieAdded] = true } }]);
        await _outbox.AddAsync(new QueuedNotification
        {
            EventId = "evt1",
            ExceptUserId = "creator",
            Inbox = new UserNotification { Type = UserNotificationType.MovieAdded, EventId = "evt1" },
            Push = new PushMessage("Nouveau film", "Alien"),
            CreatedAt = DateTimeOffset.UtcNow,
            AvailableAt = DateTimeOffset.UtcNow
        });

        await _sut.HandleAsync("creator", "evt1");

        Assert.Empty(_outbox.Pending());
        _notifications.Verify(n => n.AddAsync(It.Is<UserNotification>(u => u.Type == UserNotificationType.MovieAdded), It.IsAny<CancellationToken>()), Times.Never);
        _notifications.Verify(
            n => n.AddAsync(It.Is<UserNotification>(u => u.UserId == "u2" && u.Type == UserNotificationType.EventDeleted), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task HandleAsync_CreatorExcludedFromNotifications()
    {
        Participants("creator");

        await _sut.HandleAsync("creator", "evt1");

        _userRepo.Verify(r => r.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()), Times.Never);
        _notifications.Verify(n => n.AddAsync(It.IsAny<UserNotification>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_ParticipantOptedOut_DoesNotNotify()
    {
        Participants("u2");
        _userRepo.Setup(r => r.ListByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([new() { Id = "u2", NotificationPreferences = new Dictionary<UserNotificationType, bool> { [UserNotificationType.EventDeleted] = false } }]);

        await _sut.HandleAsync("creator", "evt1");

        _pushSender.Verify(s => s.SendAsync(It.IsAny<PushSubscription>(), It.IsAny<PushMessage>(), It.IsAny<CancellationToken>()), Times.Never);
        _notifications.Verify(n => n.AddAsync(It.IsAny<UserNotification>(), It.IsAny<CancellationToken>()), Times.Never);
    }
}
