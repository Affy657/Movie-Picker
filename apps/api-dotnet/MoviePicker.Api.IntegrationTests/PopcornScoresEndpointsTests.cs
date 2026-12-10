using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class PopcornScoresEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string Route = "/api/v1/users/me/popcorn-scores";

    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };

    private readonly MoviePickerApplicationFactory _factory;

    public PopcornScoresEndpointsTests(MoviePickerApplicationFactory factory) => _factory = factory;

    [Fact]
    public async Task Get_Anonymous_IsUnauthorized()
    {
        var response = await _factory.CreateClient().GetAsync(Route);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task Post_RecordsTheRunAndReturnsTheBoard()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Léa Moreau");

        var response = await client.PostAsJsonAsync(Route, new RecordPopcornScoreRequest { Score = 640, Seconds = 45 }, Json);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var board = await response.Content.ReadFromJsonAsync<PopcornScoresResponse>(Json);
        var me = Assert.Single(board!.Players);
        Assert.Equal((640, true, "Léa Moreau"), (me.Best, me.IsMe, me.DisplayName));
        var again = await client.GetFromJsonAsync<PopcornScoresResponse>(Route, Json);
        Assert.Equal(640, Assert.Single(again!.Players).Best);
    }

    [Fact]
    public async Task Post_ImplausibleScore_IsRefused()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);

        var response = await client.PostAsJsonAsync(Route, new RecordPopcornScoreRequest { Score = 90_000, Seconds = 3 }, Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var reason = JsonDocument.Parse(await response.Content.ReadAsStringAsync()).RootElement.GetProperty("reason").GetString();
        Assert.Equal(ErrorCodes.PopcornScoreImplausible, reason);
    }

    [Fact]
    public async Task Post_MalformedWeek_IsRefused()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory);

        var response = await client.PostAsJsonAsync(Route, new RecordPopcornScoreRequest { Score = 10, Seconds = 3, Week = "thisWeek" }, Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }
}
