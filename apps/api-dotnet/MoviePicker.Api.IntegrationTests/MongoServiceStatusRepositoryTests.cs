using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.ServiceStatus;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class MongoServiceStatusRepositoryTests : IClassFixture<MoviePickerApplicationFactory>
{
    private static readonly DateTimeOffset Origin = new(2003, 4, 1, 10, 0, 0, TimeSpan.Zero);

    private readonly MoviePickerApplicationFactory _factory;

    public MongoServiceStatusRepositoryTests(MoviePickerApplicationFactory factory)
    {
        _factory = factory;
        _ = _factory.CreateClient();
    }

    private async Task RecordAsync(ServiceStatusSample sample)
    {
        using var scope = _factory.Services.CreateScope();
        await scope.ServiceProvider.GetRequiredService<IServiceStatusRepository>().RecordAsync(sample);
    }

    private async Task<IReadOnlyList<ServiceStatusSample>> ListSinceAsync(DateTimeOffset since)
    {
        using var scope = _factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<IServiceStatusRepository>().ListSinceAsync(since);
    }

    [Fact]
    public void ProductionRepository_IsTheMongoBackedOne()
    {
        using var scope = _factory.Services.CreateScope();
        Assert.IsType<MongoServiceStatusRepository>(
            scope.ServiceProvider.GetRequiredService<IServiceStatusRepository>());
    }

    [Fact]
    public async Task RecordedSamples_ComeBackInTimeOrderFromTheGivenInstant()
    {
        var later = new ServiceStatusSample(Origin.AddMinutes(10), true, false, null, null, null);
        var earlier = new ServiceStatusSample(Origin.AddMinutes(5), true, true, true, 182, "1.76.0");
        var tooOld = new ServiceStatusSample(Origin.AddMinutes(-5), true, true, true, 90, "1.75.0");

        await RecordAsync(later);
        await RecordAsync(tooOld);
        await RecordAsync(earlier);

        var listed = await ListSinceAsync(Origin);
        var window = listed.Where(sample => sample.At < Origin.AddDays(1)).ToList();
        Assert.Equal([earlier, later], window);
    }

    [Fact]
    public async Task History_IsServedToVisitorsWithNinetyDaysAndAShortCache()
    {
        await RecordAsync(new ServiceStatusSample(DateTimeOffset.UtcNow.AddMinutes(-1), true, true, true, 120, "1.76.0"));
        var client = _factory.CreateClient();

        var response = await client.GetAsync("/api/v1/status/history");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(TimeSpan.FromMinutes(1), response.Headers.CacheControl?.MaxAge);
        var history = await response.Content.ReadFromJsonAsync<ServiceStatusHistoryResponse>();
        Assert.NotNull(history);
        Assert.Equal(ServiceStatusHistoryBuilder.DayCount, history.Days.Count);
        Assert.Contains("1.76.0", history.Days.SelectMany(day => day.Versions));
    }
}
