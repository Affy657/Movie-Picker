using System.Net;
using System.Net.Http.Json;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.ServiceStatus;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class ServiceObjectivesEndpointTests : IClassFixture<MoviePickerApplicationFactory>
{
    private readonly MoviePickerApplicationFactory _factory;

    public ServiceObjectivesEndpointTests(MoviePickerApplicationFactory factory) => _factory = factory;

    [Fact]
    public async Task Objectives_WithoutCloudMonitoring_AreServedEmptyWithAFiveMinuteCache()
    {
        var client = _factory.CreateClient();

        var response = await client.GetAsync("/api/v1/status/objectives");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(TimeSpan.FromMinutes(5), response.Headers.CacheControl?.MaxAge);
        var objectives = await response.Content.ReadFromJsonAsync<ServiceObjectivesResponse>();
        Assert.NotNull(objectives);
        Assert.Equal(ServiceObjectiveBudget.WindowDays, objectives.WindowDays);
        Assert.Empty(objectives.Objectives);
    }
}
