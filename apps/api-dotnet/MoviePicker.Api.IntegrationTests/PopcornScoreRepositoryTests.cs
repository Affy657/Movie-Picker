using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Tests.Infrastructure.Persistence;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class PopcornScoreRepositoryTests
    : PopcornScoreContract, IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private readonly IServiceScope _scope;

    public PopcornScoreRepositoryTests(MoviePickerApplicationFactory factory)
    {
        _ = factory.CreateClient();
        _scope = factory.Services.CreateScope();
        Users = _scope.ServiceProvider.GetRequiredService<IUserRepository>();
    }

    protected override IUserRepository Users { get; }

    public void Dispose() => _scope.Dispose();
}
