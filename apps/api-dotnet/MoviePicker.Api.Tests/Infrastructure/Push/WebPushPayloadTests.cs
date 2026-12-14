using System.Text.Json;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Push;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Push;

public sealed class WebPushPayloadTests
{
    private const string WebBase = "https://www.movie-picker.fr";

    private static JsonElement Serialize(PushMessage message) =>
        JsonElement.Parse(WebPushPayload.Serialize(message, WebBase));

    [Fact]
    public void Serialize_DescribesADeclarativeNotificationTheSystemCanShowWithoutTheServiceWorker()
    {
        var payload = Serialize(new PushMessage("Soirée ce soir", "Ça commence à 21 h", Tag: "evt-1", Url: "/e/abc"));

        Assert.Equal(8030, payload.GetProperty("web_push").GetInt32());
        Assert.True(payload.GetProperty("mutable").GetBoolean());
        var notification = payload.GetProperty("notification");
        Assert.Equal("Soirée ce soir", notification.GetProperty("title").GetString());
        Assert.Equal("Ça commence à 21 h", notification.GetProperty("body").GetString());
        Assert.Equal("evt-1", notification.GetProperty("tag").GetString());
        Assert.Equal("https://www.movie-picker.fr/e/abc", notification.GetProperty("navigate").GetString());
        Assert.Equal("https://www.movie-picker.fr/icons/clap-192x192.png", notification.GetProperty("icon").GetString());
    }

    [Fact]
    public void Serialize_OpensTheHomePageWhenTheMessageHasNoLink()
    {
        var notification = Serialize(new PushMessage("Titre", "Corps")).GetProperty("notification");

        Assert.Equal("https://www.movie-picker.fr/", notification.GetProperty("navigate").GetString());
        Assert.False(notification.TryGetProperty("tag", out _));
    }

    [Fact]
    public void Serialize_KeepsTheFlatFieldsThePreviousServiceWorkerReads()
    {
        var payload = Serialize(new PushMessage("Titre", "Corps", Tag: "evt-1", Url: "/e/abc"));

        Assert.Equal("Titre", payload.GetProperty("title").GetString());
        Assert.Equal("Corps", payload.GetProperty("body").GetString());
        Assert.Equal("evt-1", payload.GetProperty("tag").GetString());
        Assert.Equal("/e/abc", payload.GetProperty("url").GetString());
    }
}
