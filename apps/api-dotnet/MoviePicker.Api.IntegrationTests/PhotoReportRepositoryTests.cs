using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Tests.Infrastructure.Persistence;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class PhotoReportRepositoryTests
    : PhotoReportRepositoryContract, IClassFixture<MoviePickerApplicationFactory>, IDisposable
{
    private readonly IServiceScope _scope;

    public PhotoReportRepositoryTests(MoviePickerApplicationFactory factory)
    {
        _ = factory.CreateClient();
        _scope = factory.Services.CreateScope();
        Reports = _scope.ServiceProvider.GetRequiredService<IPhotoReportRepository>();
    }

    protected override IPhotoReportRepository Reports { get; }

    public void Dispose() => _scope.Dispose();
}
