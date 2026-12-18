using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using MoviePicker.Api.IntegrationTests.Helpers;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class EventCalendarEndpointTests : IClassFixture<MoviePickerApplicationFactory>
{
    private readonly MoviePickerApplicationFactory _factory;

    public EventCalendarEndpointTests(MoviePickerApplicationFactory factory) => _factory = factory;

    [Fact]
    public async Task Calendar_KnownNight_ServesAnIcsFileToAnyVisitor()
    {
        var host = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);
        var create = await host.PostAsJsonAsync("/api/v1/events", new { title = "Soirée Heat", date = TestDates.Upcoming, time = "21:00" });
        Assert.Equal(HttpStatusCode.Created, create.StatusCode);
        var slug = (await create.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("slug").GetString()!;

        var res = await _factory.CreateClient().GetAsync($"/api/v1/events/{slug}/calendar.ics");

        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        Assert.Equal("text/calendar", res.Content.Headers.ContentType?.MediaType);
        Assert.Equal("inline", res.Content.Headers.ContentDisposition?.DispositionType);
        var ics = await res.Content.ReadAsStringAsync();
        Assert.StartsWith("BEGIN:VCALENDAR\r\n", ics, StringComparison.Ordinal);
        Assert.Contains("SUMMARY:Soirée Heat\r\n", ics, StringComparison.Ordinal);
        Assert.Contains($"UID:{slug}@movie-picker\r\n", ics, StringComparison.Ordinal);
    }

    [Fact]
    public async Task Calendar_UnknownNight_Is404()
    {
        var res = await _factory.CreateClient().GetAsync("/api/v1/events/nope-nope/calendar.ics");

        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }
}
