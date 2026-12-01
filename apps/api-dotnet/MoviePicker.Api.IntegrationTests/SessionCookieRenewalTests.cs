using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Net.Http.Headers;
using MongoDB.Bson;
using MongoDB.Driver;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class SessionCookieRenewalTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string Password = "abcd1234";
    private const string IphoneSafari =
        "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

    private readonly MoviePickerApplicationFactory _factory;

    public SessionCookieRenewalTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private async Task<(HttpClient Browser, string UserId)> SignedInIphoneAsync()
    {
        var browser = _factory.CreateClient(new WebApplicationFactoryClientOptions { HandleCookies = true });
        browser.DefaultRequestHeaders.UserAgent.ParseAdd(IphoneSafari);
        var registered = await browser.PostAsJsonAsync(
            "/api/v1/auth/register",
            new RegisterRequest { Email = $"renewal{Guid.NewGuid():N}@test.local", Password = Password, DisplayName = "Iphone" });
        Assert.Equal(HttpStatusCode.Created, registered.StatusCode);
        using var profile = JsonDocument.Parse(await browser.GetStringAsync("/api/v1/auth/me"));
        return (browser, profile.RootElement.GetProperty("userId").GetString()!);
    }

    private async Task SignedInDaysAgoAsync(string userId, int days)
    {
        var signedInAt = DateTime.UtcNow.AddDays(-days);
        using var scope = _factory.Services.CreateScope();
        var sessions = scope.ServiceProvider.GetRequiredService<IMongoDatabase>().GetCollection<BsonDocument>("auth_sessions");
        await sessions.UpdateManyAsync(
            Builders<BsonDocument>.Filter.Eq("userId", userId),
            Builders<BsonDocument>.Update
                .Set("createdAtUtc", signedInAt)
                .Set("expiresAtUtc", signedInAt.Add(AuthConstants.SessionLifetime)));
        _factory.Services.GetRequiredService<AuthTicketCache>().InvalidateUser(userId);
    }

    private static SetCookieHeaderValue? SessionCookieOf(HttpResponseMessage response) =>
        response.Headers.TryGetValues("Set-Cookie", out var values)
            ? SetCookieHeaderValue.ParseList(values.ToList()).SingleOrDefault(c => c.Name == AuthConstants.CookieName)
            : null;

    [Fact]
    public async Task SessionUsedTheNextDay_IsWrittenAgainForAnotherFullLifetime()
    {
        var (browser, userId) = await SignedInIphoneAsync();
        await SignedInDaysAgoAsync(userId, days: 2);

        var response = await browser.GetAsync("/api/v1/auth/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var cookie = SessionCookieOf(response);
        Assert.NotNull(cookie);
        Assert.True(cookie.Expires >= DateTimeOffset.UtcNow.Add(AuthConstants.SessionLifetime).AddMinutes(-5));
    }

    [Fact]
    public async Task SessionUsedAgainTheSameDay_KeepsItsCookie()
    {
        var (browser, _) = await SignedInIphoneAsync();

        var response = await browser.GetAsync("/api/v1/auth/me");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Null(SessionCookieOf(response));
    }
}
