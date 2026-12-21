using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Tests.Infrastructure.Persistence;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class NotificationOutboxRepositoryTests
    : NotificationOutboxContract, IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private readonly IServiceScope _scope;

    public NotificationOutboxRepositoryTests(MoviePickerApplicationFactory factory)
    {
        _ = factory.CreateClient();
        _scope = factory.Services.CreateScope();
        Outbox = _scope.ServiceProvider.GetRequiredService<INotificationOutboxRepository>();
    }

    protected override INotificationOutboxRepository Outbox { get; }

    public void Dispose() => _scope.Dispose();
}
