using Microsoft.Extensions.Logging.Abstractions;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;

namespace MoviePicker.Api.Tests.Builders;

public static class TestAudienceNotifier
{
    public static EventAudienceNotifier Over(
        IParticipantRepository participants,
        IUserRepository users,
        IPushSubscriptionRepository subscriptions,
        IPushNotificationSender sender,
        IUserNotificationRepository notifications,
        INotificationOutboxRepository? outbox = null,
        TimeProvider? clock = null) =>
        new(
            outbox ?? new InMemoryNotificationOutboxRepository(),
            new RecordingUnitOfWork(),
            participants,
            users,
            subscriptions,
            sender,
            notifications,
            NullLogger<EventAudienceNotifier>.Instance,
            clock ?? TimeProvider.System);
}
