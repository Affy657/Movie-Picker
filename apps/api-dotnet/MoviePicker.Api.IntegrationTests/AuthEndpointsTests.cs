using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class AuthEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private static readonly JsonSerializerOptions JsonReadOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };

    private readonly MoviePickerApplicationFactory _factory;

    public AuthEndpointsTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private static void ApplySessionCookie(HttpClient client, HttpResponseMessage response)
    {
        if (!response.Headers.TryGetValues("Set-Cookie", out var headers))
            return;
        foreach (var header in headers)
        {
            var prefix = AuthConstants.CookieName + "=";
            if (header.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            {
                var pair = header.Split(';')[0].Trim();
                client.DefaultRequestHeaders.Remove("Cookie");
                client.DefaultRequestHeaders.Add("Cookie", pair);
                return;
            }
        }
    }

    [Fact]
    public async Task Register_Then_GetMe_ReturnsProfile()
    {
        var client = _factory.CreateClient();
        var email = $"u{Guid.NewGuid():N}@test.local";
        var register = new RegisterRequest
        {
            Email = email,
            Password = "abcd1234",
            DisplayName = "Intégration"
        };

        var reg = await client.PostAsJsonAsync("/api/v1/auth/register", register);
        Assert.Equal(HttpStatusCode.Created, reg.StatusCode);
        ApplySessionCookie(client, reg);

        var me = await client.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        Assert.True(me.Headers.CacheControl?.NoStore);
        var profile = await me.Content.ReadFromJsonAsync<UserProfileResponse>(JsonReadOptions);
        Assert.NotNull(profile);
        Assert.Equal("Intégration", profile.DisplayName);
        Assert.Contains("***", profile.EmailMasked, StringComparison.Ordinal);
        Assert.NotEqual(default, profile.CreatedAt);
        Assert.True(profile.CreatedAt <= DateTimeOffset.UtcNow.AddMinutes(1));
    }

    [Fact]
    public async Task GetMe_WithoutSession_Returns401()
    {
        var client = _factory.CreateClient();
        var me = await client.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, me.StatusCode);
    }

    [Fact]
    public async Task Register_EmailLongerThanAnAddressCanBe_Returns400()
    {
        var client = _factory.CreateClient();
        var email = new string('a', 250) + "@example.com";

        var res = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "Long" });

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task Register_PasswordOverTheLimit_SaysWhichLimit()
    {
        var client = _factory.CreateClient();

        var res = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = $"long-{Guid.NewGuid():N}@example.com", Password = new string('a', 140) + "1", DisplayName = "Long" });

        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(ErrorCodes.PasswordTooLong, body.GetProperty("reason").GetString());
    }

    [Fact]
    public async Task Register_DuplicateEmail_Returns409()
    {
        var client = _factory.CreateClient();
        var email = $"dup{Guid.NewGuid():N}@test.local";
        var body = new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "A" };
        var first = await client.PostAsJsonAsync("/api/v1/auth/register", body);
        Assert.Equal(HttpStatusCode.Created, first.StatusCode);
        var second = await client.PostAsJsonAsync("/api/v1/auth/register", body);
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
    }

    [Fact]
    public async Task Login_InvalidPassword_Returns401()
    {
        var client = _factory.CreateClient();
        var email = $"login{Guid.NewGuid():N}@test.local";
        await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "L" });

        var login = await client.PostAsJsonAsync(
            "/api/v1/auth/login",
            new LoginRequest { Email = email, Password = "wrongpass1" });
        Assert.Equal(HttpStatusCode.Unauthorized, login.StatusCode);
    }

    [Fact]
    public async Task Login_Then_GetMe_ReturnsProfile()
    {
        var client = _factory.CreateClient();
        var email = $"logok{Guid.NewGuid():N}@test.local";
        await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "L1" });
        client.DefaultRequestHeaders.Remove("Cookie");

        var login = await client.PostAsJsonAsync(
            "/api/v1/auth/login",
            new LoginRequest { Email = email, Password = "abcd1234" });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        ApplySessionCookie(client, login);

        var me = await client.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        var profile = await me.Content.ReadFromJsonAsync<UserProfileResponse>(JsonReadOptions);
        Assert.NotNull(profile);
        Assert.Equal("L1", profile!.DisplayName);
    }

    [Fact]
    public async Task Logout_Then_GetMe_Returns401()
    {
        var client = _factory.CreateClient();
        var email = $"out{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "O" });
        ApplySessionCookie(client, reg);

        var logout = await client.PostAsync("/api/v1/auth/logout", null);
        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);

        var me = await client.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, me.StatusCode);
    }

    [Fact]
    public async Task Logout_WithTheDeviceEndpoint_StopsPushingToThatDevice()
    {
        var client = _factory.CreateClient();
        var email = $"push{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "P" });
        ApplySessionCookie(client, reg);
        var me = await (await client.GetAsync("/api/v1/auth/me")).Content.ReadFromJsonAsync<System.Text.Json.JsonElement>();
        var userId = me.GetProperty("userId").GetString()!;
        var endpoint = "https://fcm.googleapis.com/fcm/send/" + Guid.NewGuid().ToString("N");
        var subscribe = await client.PostAsJsonAsync(
            "/api/v1/notifications/subscriptions",
            new { endpoint, p256dh = "key", auth = "auth" });
        Assert.True(subscribe.IsSuccessStatusCode, $"subscribe answered {(int)subscribe.StatusCode}");

        var logout = await client.PostAsJsonAsync("/api/v1/auth/logout", new { pushEndpoint = endpoint });

        Assert.Equal(HttpStatusCode.NoContent, logout.StatusCode);
        using var scope = _factory.Services.CreateScope();
        var subscriptions = scope.ServiceProvider.GetRequiredService<MoviePicker.Api.Application.Ports.IPushSubscriptionRepository>();
        Assert.Empty(await subscriptions.ListByUserIdAsync(userId));
    }

    [Fact]
    public async Task PatchMe_UpdatesDisplayName()
    {
        var client = _factory.CreateClient();
        var email = $"patch{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "Before" });
        ApplySessionCookie(client, reg);

        var patch = await client.PatchAsJsonAsync(
            "/api/v1/auth/me",
            new PatchUserProfileRequest { DisplayName = "After" });
        Assert.Equal(HttpStatusCode.OK, patch.StatusCode);
        var updated = await patch.Content.ReadFromJsonAsync<UserProfileResponse>(JsonReadOptions);
        Assert.NotNull(updated);
        Assert.Equal("After", updated!.DisplayName);

        var me = await client.GetAsync("/api/v1/auth/me");
        var again = await me.Content.ReadFromJsonAsync<UserProfileResponse>(JsonReadOptions);
        Assert.Equal("After", again!.DisplayName);
    }

    [Fact]
    public async Task Register_WeakPassword_Returns400()
    {
        var client = _factory.CreateClient();
        var res = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest
            {
                Email = $"weak{Guid.NewGuid():N}@test.local",
                Password = "short",
                DisplayName = "W"
            });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task Login_UnknownEmail_Returns401()
    {
        var client = _factory.CreateClient();
        var login = await client.PostAsJsonAsync(
            "/api/v1/auth/login",
            new LoginRequest { Email = $"ghost{Guid.NewGuid():N}@test.local", Password = "abcd1234" });
        Assert.Equal(HttpStatusCode.Unauthorized, login.StatusCode);
    }

    [Fact]
    public async Task ChangePassword_Success_Returns204_AndSessionIsInvalidated()
    {
        var client = _factory.CreateClient();
        var email = $"cp{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "CP" });
        Assert.Equal(HttpStatusCode.Created, reg.StatusCode);
        ApplySessionCookie(client, reg);

        var change = await client.PatchAsJsonAsync(
            "/api/v1/auth/me/password",
            new ChangePasswordRequest { CurrentPassword = "abcd1234", NewPassword = "wxyz5678" });
        Assert.Equal(HttpStatusCode.NoContent, change.StatusCode);

        ApplySessionCookie(client, change);
        var me = await client.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, me.StatusCode);

        client.DefaultRequestHeaders.Remove("Cookie");
        var login = await client.PostAsJsonAsync(
            "/api/v1/auth/login",
            new LoginRequest { Email = email, Password = "wxyz5678" });
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
    }

    [Fact]
    public async Task ChangePassword_SignsOutTheSessionsOpenedElsewhere()
    {
        var email = $"cpelsewhere{Guid.NewGuid():N}@test.local";
        var current = _factory.CreateClient();
        var reg = await current.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "CP" });
        ApplySessionCookie(current, reg);
        var elsewhere = _factory.CreateClient();
        var login = await elsewhere.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest { Email = email, Password = "abcd1234" });
        ApplySessionCookie(elsewhere, login);
        Assert.Equal(HttpStatusCode.OK, (await elsewhere.GetAsync("/api/v1/auth/me")).StatusCode);

        var change = await current.PatchAsJsonAsync(
            "/api/v1/auth/me/password",
            new ChangePasswordRequest { CurrentPassword = "abcd1234", NewPassword = "wxyz5678" });

        Assert.Equal(HttpStatusCode.NoContent, change.StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await elsewhere.GetAsync("/api/v1/auth/me")).StatusCode);
    }

    [Fact]
    public async Task ChangePassword_WrongCurrent_Returns401()
    {
        var client = _factory.CreateClient();
        var email = $"cpw{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "CPW" });
        ApplySessionCookie(client, reg);

        var change = await client.PatchAsJsonAsync(
            "/api/v1/auth/me/password",
            new ChangePasswordRequest { CurrentPassword = "wrongpass1", NewPassword = "wxyz5678" });
        Assert.Equal(HttpStatusCode.Unauthorized, change.StatusCode);

        client.DefaultRequestHeaders.Remove("Cookie");
        var loginOld = await client.PostAsJsonAsync(
            "/api/v1/auth/login",
            new LoginRequest { Email = email, Password = "abcd1234" });
        Assert.Equal(HttpStatusCode.OK, loginOld.StatusCode);
    }

    [Fact]
    public async Task ChangePassword_WeakNewPassword_Returns400()
    {
        var client = _factory.CreateClient();
        var email = $"cpweak{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "CPK" });
        ApplySessionCookie(client, reg);

        var change = await client.PatchAsJsonAsync(
            "/api/v1/auth/me/password",
            new ChangePasswordRequest { CurrentPassword = "abcd1234", NewPassword = "short" });
        Assert.Equal(HttpStatusCode.BadRequest, change.StatusCode);
    }

    [Fact]
    public async Task ChangePassword_Unauthenticated_Returns401()
    {
        var client = _factory.CreateClient();
        var change = await client.PatchAsJsonAsync(
            "/api/v1/auth/me/password",
            new ChangePasswordRequest { CurrentPassword = "abcd1234", NewPassword = "wxyz5678" });
        Assert.Equal(HttpStatusCode.Unauthorized, change.StatusCode);
    }

    [Fact]
    public async Task PatchMe_CharacterAvatar_IsSavedAndReturned()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Character Avatar");

        var patch = await client.PatchAsJsonAsync("/api/v1/auth/me", new PatchUserProfileRequest { AvatarId = "femme-fatale" });

        Assert.Equal(HttpStatusCode.OK, patch.StatusCode);
        var updated = await patch.Content.ReadFromJsonAsync<UserProfileResponse>(JsonReadOptions);
        Assert.Equal("femme-fatale", updated!.AvatarId);
    }

    [Fact]
    public async Task PatchMe_UnknownAvatar_IsRefused()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Unknown Avatar");

        var patch = await client.PatchAsJsonAsync("/api/v1/auth/me", new PatchUserProfileRequest { AvatarId = "darth-vader" });

        Assert.Equal(HttpStatusCode.BadRequest, patch.StatusCode);
    }

    [Fact]
    public async Task PatchMe_AccentColor_UpdatesAndReturns()
    {
        var client = _factory.CreateClient();
        var email = $"acc{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "AC" });
        ApplySessionCookie(client, reg);

        var patch = await client.PatchAsJsonAsync(
            "/api/v1/auth/me",
            new PatchUserProfileRequest { AccentColor = "purple" });
        Assert.Equal(HttpStatusCode.OK, patch.StatusCode);
        var updated = await patch.Content.ReadFromJsonAsync<UserProfileResponse>(JsonReadOptions);
        Assert.NotNull(updated);
        Assert.Equal(AccentColor.Purple, updated!.AccentColor);
    }

    [Fact]
    public async Task PatchMe_AccentColor_ShowsOnThePublicProfileToAnonymousVisitors()
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Couleur Publique");
        var patch = await client.PatchAsJsonAsync("/api/v1/auth/me", new PatchUserProfileRequest { AccentColor = "pink" });
        var me = await patch.Content.ReadFromJsonAsync<UserProfileResponse>(JsonReadOptions);

        var raw = await _factory.CreateClient().GetStringAsync($"/api/v1/users/{me!.Handle}");

        Assert.Contains("\"accentColor\":\"pink\"", raw);
    }

    [Theory]
    [InlineData("gold", "gold")]
    [InlineData("indigo", "purple")]
    public async Task PatchMe_AccentColor_TakesTheNewPaletteAndARetiredColourFromACachedApp(string sent, string served)
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, "Palette");

        var patch = await client.PatchAsJsonAsync("/api/v1/auth/me", new { accentColor = sent });

        Assert.Equal(HttpStatusCode.OK, patch.StatusCode);
        Assert.Contains($"\"accentColor\":\"{served}\"", await patch.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task PatchMe_InvalidAccentColor_Returns400()
    {
        var client = _factory.CreateClient();
        var email = $"accbad{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "AB" });
        ApplySessionCookie(client, reg);

        var patch = await client.PatchAsJsonAsync(
            "/api/v1/auth/me",
            new { accentColor = "fuchsia" });
        Assert.Equal(HttpStatusCode.BadRequest, patch.StatusCode);
    }

    [Fact]
    public async Task PatchMe_InvalidUiTheme_Returns400()
    {
        var client = _factory.CreateClient();
        var email = $"badtheme{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "T" });
        ApplySessionCookie(client, reg);

        var patch = await client.PatchAsJsonAsync(
            "/api/v1/auth/me",
            new { uiTheme = "invalid" });
        Assert.Equal(HttpStatusCode.BadRequest, patch.StatusCode);
    }

    [Fact]
    public async Task PatchMe_RatingScale_UpdatesAndReturns()
    {
        var client = _factory.CreateClient();
        var email = $"rating{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "RS" });
        ApplySessionCookie(client, reg);

        var patch = await client.PatchAsJsonAsync(
            "/api/v1/auth/me",
            new PatchUserProfileRequest { RatingScale = "ten" });
        Assert.Equal(HttpStatusCode.OK, patch.StatusCode);
        var updated = await patch.Content.ReadFromJsonAsync<UserProfileResponse>(JsonReadOptions);
        Assert.NotNull(updated);
        Assert.Equal(RatingScale.Ten, updated!.RatingScale);

        var me = await client.GetAsync("/api/v1/auth/me");
        var meBody = await me.Content.ReadFromJsonAsync<UserProfileResponse>(JsonReadOptions);
        Assert.Equal(RatingScale.Ten, meBody!.RatingScale);
    }

    [Fact]
    public async Task PatchMe_InvalidRatingScale_Returns400()
    {
        var client = _factory.CreateClient();
        var email = $"badrating{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "BR" });
        ApplySessionCookie(client, reg);

        var patch = await client.PatchAsJsonAsync(
            "/api/v1/auth/me",
            new { ratingScale = "seven" });
        Assert.Equal(HttpStatusCode.BadRequest, patch.StatusCode);
    }

    [Fact]
    public async Task OAuthProviders_NoneConfigured_ReturnsEmptyList()
    {
        var client = _factory.CreateClient();
        var res = await client.GetAsync("/api/v1/auth/oauth/providers");
        Assert.Equal(HttpStatusCode.OK, res.StatusCode);
        var body = await res.Content.ReadFromJsonAsync<OAuthProvidersResponse>(JsonReadOptions);
        Assert.NotNull(body);
        Assert.Empty(body!.Providers);
    }

    [Fact]
    public async Task OAuthStart_ProviderDisabled_Returns404()
    {
        var client = _factory.CreateClient();
        var res = await client.GetAsync("/api/v1/auth/oauth/google/start");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task OAuthStart_UnknownProvider_Returns404()
    {
        var client = _factory.CreateClient();
        var res = await client.GetAsync("/api/v1/auth/oauth/facebook/start");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task UnlinkIdentity_Unauthenticated_Returns401()
    {
        var client = _factory.CreateClient();
        var res = await client.DeleteAsync("/api/v1/auth/me/identities/google");
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task UnlinkIdentity_NotLinked_Returns404()
    {
        var client = _factory.CreateClient();
        var email = $"unlink{Guid.NewGuid():N}@test.local";
        var reg = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "U" });
        ApplySessionCookie(client, reg);

        var res = await client.DeleteAsync("/api/v1/auth/me/identities/google");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }

    [Fact]
    public async Task UnlinkIdentity_KeepsTheCurrentSession_AndSignsOutEveryOtherOne()
    {
        var email = $"unlinkall{Guid.NewGuid():N}@test.local";
        var current = _factory.CreateClient();
        var reg = await current.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = "abcd1234", DisplayName = "U" });
        ApplySessionCookie(current, reg);
        var elsewhere = _factory.CreateClient();
        var login = await elsewhere.PostAsJsonAsync("/api/v1/auth/login", new LoginRequest { Email = email, Password = "abcd1234" });
        ApplySessionCookie(elsewhere, login);
        using (var scope = _factory.Services.CreateScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<IUserRepository>();
            var user = await users.GetByEmailAsync(email);
            await users.UpdateAsync(user! with
            {
                Identities = [new LinkedIdentity { Provider = "github", Subject = Guid.NewGuid().ToString("N"), Email = email, LinkedAt = DateTimeOffset.UtcNow }]
            });
        }

        var unlink = await current.DeleteAsync("/api/v1/auth/me/identities/github");

        Assert.Equal(HttpStatusCode.NoContent, unlink.StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await current.GetAsync("/api/v1/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await elsewhere.GetAsync("/api/v1/auth/me")).StatusCode);
    }
}
