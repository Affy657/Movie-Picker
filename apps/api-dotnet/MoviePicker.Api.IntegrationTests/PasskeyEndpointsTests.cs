using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Passkeys;
using MoviePicker.Api.TestSupport.Passkeys;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class PasskeyEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string Password = "abcd1234";
    private const string WebOrigin = "https://web.integration.test";
    private static readonly Guid WindowsHello = Guid.Parse("08987058-cadc-4b81-b6e1-30de50dcbe96");

    private static readonly JsonSerializerOptions JsonReadOptions = new()
    {
        PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) }
    };

    private readonly MoviePickerApplicationFactory _factory;

    public PasskeyEndpointsTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private async Task<HttpClient> RegisterWithPasswordAsync()
    {
        var client = _factory.CreateClient();
        var register = await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = $"u{Guid.NewGuid():N}@test.local", Password = Password, DisplayName = "Clé" });
        register.EnsureSuccessStatusCode();
        return client;
    }

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response) =>
        (await response.Content.ReadFromJsonAsync<T>(JsonReadOptions))!;

    private static async Task<string?> ErrorCodeOf(HttpResponseMessage response)
    {
        using var body = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        return body.RootElement.TryGetProperty("reason", out var reason) ? reason.GetString() : null;
    }

    private static async Task<HttpResponseMessage> AddPasskeyAsync(HttpClient client, SoftwareAuthenticator authenticator)
    {
        var start = await client.PostAsJsonAsync("/api/v1/auth/me/passkeys/options", new StartPasskeyRegistrationRequest());
        Assert.Equal(HttpStatusCode.OK, start.StatusCode);
        var options = await ReadAsync<PasskeyOptionsResponse>(start);
        return await client.PostAsJsonAsync(
            "/api/v1/auth/me/passkeys",
            new FinishPasskeyCeremonyRequest { Token = options.Token, Credential = authenticator.Create(options.Options) });
    }

    private static async Task<HttpResponseMessage> SignInAsync(HttpClient client, SoftwareAuthenticator authenticator)
    {
        var start = await client.PostAsync("/api/v1/auth/passkeys/sign-in/options", null);
        Assert.Equal(HttpStatusCode.OK, start.StatusCode);
        var options = await ReadAsync<PasskeyOptionsResponse>(start);
        return await client.PostAsJsonAsync(
            "/api/v1/auth/passkeys/sign-in",
            new FinishPasskeyCeremonyRequest { Token = options.Token, Credential = authenticator.Get(options.Options) });
    }

    private static async Task<UserProfileResponse> ProfileAsync(HttpClient client) =>
        (await client.GetFromJsonAsync<UserProfileResponse>("/api/v1/auth/me", JsonReadOptions))!;

    [Fact]
    public async Task AddedPasskey_IsListedAndSignsTheAccountBackIn()
    {
        var client = await RegisterWithPasswordAsync();
        using var authenticator = new SoftwareAuthenticator(WebOrigin, WindowsHello);

        var added = await AddPasskeyAsync(client, authenticator);

        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        var passkey = await ReadAsync<PasskeyResponse>(added);
        Assert.Equal(PasskeyAuthenticator.WindowsHello, passkey.Authenticator);
        var list = await client.GetFromJsonAsync<PasskeyListResponse>("/api/v1/auth/me/passkeys", JsonReadOptions);
        Assert.Equal(passkey.Id, Assert.Single(list!.Items).Id);
        var profile = await ProfileAsync(client);
        Assert.Equal(1, profile.PasskeyCount);

        Assert.Equal(HttpStatusCode.NoContent, (await client.PostAsync("/api/v1/auth/logout", null)).StatusCode);
        var signIn = await SignInAsync(client, authenticator);

        Assert.Equal(HttpStatusCode.OK, signIn.StatusCode);
        Assert.Equal(profile.UserId, (await ReadAsync<PasskeySignInResponse>(signIn)).UserId);
        Assert.Equal(profile.UserId, (await ProfileAsync(client)).UserId);
        var used = await client.GetFromJsonAsync<PasskeyListResponse>("/api/v1/auth/me/passkeys", JsonReadOptions);
        Assert.NotNull(Assert.Single(used!.Items).LastUsedAt);
    }

    [Fact]
    public async Task SignIn_WithAPasskeyOfNoAccount_SaysItIsUnknown()
    {
        var client = _factory.CreateClient();
        using var stranger = new SoftwareAuthenticator(WebOrigin, WindowsHello);
        var options = await ReadAsync<PasskeyOptionsResponse>(await client.PostAsync("/api/v1/auth/passkeys/sign-in/options", null));
        stranger.Create(StrangerRegistrationOptions);

        var signIn = await client.PostAsJsonAsync(
            "/api/v1/auth/passkeys/sign-in",
            new FinishPasskeyCeremonyRequest { Token = options.Token, Credential = stranger.Get(options.Options) });

        Assert.Equal(HttpStatusCode.BadRequest, signIn.StatusCode);
        Assert.Equal(ErrorCodes.PasskeyUnknown, await ErrorCodeOf(signIn));
        Assert.Equal(HttpStatusCode.Unauthorized, (await client.GetAsync("/api/v1/auth/me")).StatusCode);
    }

    private const string StrangerRegistrationOptions =
        "{\"rp\":{\"id\":\"web.integration.test\"},\"user\":{\"id\":\"AAAA\"},\"challenge\":\"AAAA\"}";

    [Fact]
    public async Task PasswordlessSignUp_OpensAnAccountWhoseOnlyPasskeyCannotBeDeleted()
    {
        var client = _factory.CreateClient();
        using var authenticator = new SoftwareAuthenticator(WebOrigin, WindowsHello);
        var email = $"p{Guid.NewGuid():N}@test.local";
        var start = await client.PostAsJsonAsync(
            "/api/v1/auth/passkeys/sign-up/options",
            new StartPasskeySignUpRequest { Email = email, DisplayName = "Sans mot de passe" });
        Assert.Equal(HttpStatusCode.OK, start.StatusCode);
        var options = await ReadAsync<PasskeyOptionsResponse>(start);

        var signUp = await client.PostAsJsonAsync(
            "/api/v1/auth/passkeys/sign-up",
            new FinishPasskeyCeremonyRequest { Token = options.Token, Credential = authenticator.Create(options.Options), Locale = "fr" });

        Assert.Equal(HttpStatusCode.Created, signUp.StatusCode);
        var profile = await ProfileAsync(client);
        Assert.False(profile.HasPassword);
        Assert.Equal(1, profile.PasskeyCount);
        Assert.Equal(email, profile.Email);
        var passkey = Assert.Single((await client.GetFromJsonAsync<PasskeyListResponse>("/api/v1/auth/me/passkeys", JsonReadOptions))!.Items);
        var delete = await client.DeleteAsync($"/api/v1/auth/me/passkeys/{passkey.Id}");
        Assert.Equal(HttpStatusCode.BadRequest, delete.StatusCode);
        Assert.Equal(ErrorCodes.LastLoginMethod, await ErrorCodeOf(delete));
    }

    [Fact]
    public async Task SignUp_WithATakenEmail_IsAConflict()
    {
        var client = _factory.CreateClient();
        var email = $"t{Guid.NewGuid():N}@test.local";
        (await client.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = email, Password = Password, DisplayName = "Déjà" })).EnsureSuccessStatusCode();

        var start = await _factory.CreateClient().PostAsJsonAsync(
            "/api/v1/auth/passkeys/sign-up/options",
            new StartPasskeySignUpRequest { Email = email, DisplayName = "Autre" });

        Assert.Equal(HttpStatusCode.Conflict, start.StatusCode);
        Assert.Equal(ErrorCodes.EmailTaken, await ErrorCodeOf(start));
    }

    [Fact]
    public async Task Rename_ThenDelete_UpdatesTheList()
    {
        var client = await RegisterWithPasswordAsync();
        using var authenticator = new SoftwareAuthenticator(WebOrigin, WindowsHello);
        var passkey = await ReadAsync<PasskeyResponse>(await AddPasskeyAsync(client, authenticator));

        var rename = await client.PatchAsJsonAsync($"/api/v1/auth/me/passkeys/{passkey.Id}", new RenamePasskeyRequest { Name = " Mon  PC " });

        Assert.Equal(HttpStatusCode.OK, rename.StatusCode);
        Assert.Equal("Mon PC", (await ReadAsync<PasskeyResponse>(rename)).Name);
        Assert.Equal(HttpStatusCode.NoContent, (await client.DeleteAsync($"/api/v1/auth/me/passkeys/{passkey.Id}")).StatusCode);
        Assert.Empty((await client.GetFromJsonAsync<PasskeyListResponse>("/api/v1/auth/me/passkeys", JsonReadOptions))!.Items);
        Assert.Equal(HttpStatusCode.NotFound, (await client.DeleteAsync($"/api/v1/auth/me/passkeys/{passkey.Id}")).StatusCode);
    }

    [Fact]
    public async Task PromptSnooze_ShowsOnTheProfile()
    {
        var client = await RegisterWithPasswordAsync();

        var snooze = await client.PostAsync("/api/v1/auth/me/passkeys/prompt-snooze", null);

        Assert.Equal(HttpStatusCode.NoContent, snooze.StatusCode);
        Assert.True((await ProfileAsync(client)).PasskeyPromptSnoozedUntil > DateTimeOffset.UtcNow.AddDays(29));
    }

    [Theory]
    [InlineData("GET", "/api/v1/auth/me/passkeys")]
    [InlineData("POST", "/api/v1/auth/me/passkeys/options")]
    [InlineData("POST", "/api/v1/auth/me/passkeys/prompt-snooze")]
    [InlineData("DELETE", "/api/v1/auth/me/passkeys/abc")]
    public async Task AccountRoutes_RequireASession(string method, string path)
    {
        using var request = new HttpRequestMessage(new HttpMethod(method), path);
        if (method == "POST")
            request.Content = JsonContent.Create(new { });

        var response = await _factory.CreateClient().SendAsync(request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }
}
