using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Tests.Infrastructure.Persistence;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class AdminAuditRepositoryTests
    : AdminAuditRepositoryContract, IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private readonly IServiceScope _scope;

    public AdminAuditRepositoryTests(MoviePickerApplicationFactory factory)
    {
        _ = factory.CreateClient();
        _scope = factory.Services.CreateScope();
        Journal = _scope.ServiceProvider.GetRequiredService<IAdminAuditRepository>();
    }

    protected override IAdminAuditRepository Journal { get; }

    public void Dispose() => _scope.Dispose();
}
