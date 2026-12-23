using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Tests.Infrastructure.Persistence;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class LetterboxdImportRepositoryTests
    : LetterboxdImportRepositoryContract, IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private readonly IServiceScope _scope;

    public LetterboxdImportRepositoryTests(MoviePickerApplicationFactory factory)
    {
        _ = factory.CreateClient();
        _scope = factory.Services.CreateScope();
        Imports = _scope.ServiceProvider.GetRequiredService<ILetterboxdImportRepository>();
    }

    protected override ILetterboxdImportRepository Imports { get; }

    public void Dispose() => _scope.Dispose();
}
