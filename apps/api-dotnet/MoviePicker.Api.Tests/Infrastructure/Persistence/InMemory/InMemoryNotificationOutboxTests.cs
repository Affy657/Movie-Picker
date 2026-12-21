using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.InMemory;

public sealed class InMemoryNotificationOutboxTests : NotificationOutboxContract
{
    protected override INotificationOutboxRepository Outbox { get; } = new InMemoryNotificationOutboxRepository();
}
