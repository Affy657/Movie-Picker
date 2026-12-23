using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class AvatarFrameEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string FrameRoute = "/api/v1/users/me/avatar-frame";
    private const string FramesRoute = "/api/v1/users/me/avatar-frames";

    private static readonly JsonSerializerOptions Json = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        PropertyNameCaseInsensitive = true,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };

    private readonly MoviePickerApplicationFactory _factory;

    public AvatarFrameEndpointsTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private static async Task<UserProfileResponse> MeAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<UserProfileResponse>("/api/v1/auth/me", Json))!;

    private async Task MarkSupporterAsync(string userId)
    {
        using var scope = _factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
        await users.MarkEmailVerifiedAsync(userId, DateTimeOffset.UtcNow);
        await users.MarkSupporterAsync(userId, DateTimeOffset.UtcNow);
    }

    [Fact]
    public async Task AvatarFrame_Anonymous_IsUnauthorized()
    {
        var anonymous = _factory.CreateClient();

        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.GetAsync(FramesRoute)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PutAsJsonAsync(FrameRoute, new { frame = "patron" }, Json)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.DeleteAsync(FrameRoute)).StatusCode);
    }

    [Fact]
    public async Task AvatarFrames_ANewMember_SeesEveryFrameLocked()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Cadre Neuf");

        var frames = (await client.GetFromJsonAsync<AvatarFramesResponse>(FramesRoute, Json))!;

        Assert.Null(frames.Selected);
        Assert.Equal(AvatarFrameRules.All, frames.Frames.Select(f => f.Id));
        Assert.All(frames.Frames, f => Assert.False(f.Unlocked));
    }

    [Fact]
    public async Task AvatarFrame_LockedFrame_IsRefusedWithItsCode()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Cadre Verrou");

        var response = await client.PutAsJsonAsync(FrameRoute, new { frame = "filmGold" }, Json);

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        Assert.Equal(
            ErrorCodes.AvatarFrameLocked,
            JsonElement.Parse(await response.Content.ReadAsStringAsync()).GetProperty("reason").GetString());
    }

    [Theory]
    [InlineData("{\"frame\":\"golden\"}")]
    [InlineData("{}")]
    [InlineData("{\"frame\":99}")]
    public async Task AvatarFrame_UnknownOrMissingFrame_IsABadRequest(string body)
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Cadre Inconnu");

        var response = await client.PutAsync(FrameRoute, new StringContent(body, System.Text.Encoding.UTF8, "application/json"));

        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task AvatarFrame_ChosenBySupporter_ShowsOnThePublicProfile_UntilRemoved()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Cadre Mecene");
        var me = await MeAsync(client);
        await MarkSupporterAsync(me.UserId);

        var response = await client.PutAsJsonAsync(FrameRoute, new { frame = "patron" }, Json);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(AvatarFrame.Patron, (await response.Content.ReadFromJsonAsync<UserProfileResponse>(Json))!.AvatarFrame);
        var visitor = await _factory.CreateClient().GetFromJsonAsync<PublicProfileResponse>($"/api/v1/users/{me.Handle}", Json);
        Assert.Equal(AvatarFrame.Patron, visitor!.AvatarFrame);

        Assert.Equal(HttpStatusCode.OK, (await client.DeleteAsync(FrameRoute)).StatusCode);
        Assert.Null((await MeAsync(client)).AvatarFrame);
    }
}
