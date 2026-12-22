using System.Text.Json;
using System.Text.Json.Serialization;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Push;

public static class WebPushPayload
{
    private const int DeclarativePushMagic = 8030;

    private const string NotificationIconPath = "/icons/clap-192x192.png";

    private static readonly JsonSerializerOptions SerializerOptions = new()
    {
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    public static string Serialize(PushMessage message, string webBaseUrl)
    {
        var payload = new DeclarativePushPayload(
            DeclarativePushMagic,
            new DeclarativeNotification(
                message.Title,
                message.Body,
                message.Tag,
                AbsoluteUrl(webBaseUrl, message.Url ?? FrontRoutes.Home),
                AbsoluteUrl(webBaseUrl, NotificationIconPath)
            ),
            true,
            message.Title,
            message.Body,
            message.Tag,
            message.Url
        );
        return JsonSerializer.Serialize(payload, SerializerOptions);
    }

    private static string AbsoluteUrl(string webBaseUrl, string path) =>
        new Uri(new Uri(webBaseUrl), path).ToString();

    private sealed record DeclarativePushPayload(
        [property: JsonPropertyName("web_push")] int WebPush,
        [property: JsonPropertyName("notification")] DeclarativeNotification Notification,
        [property: JsonPropertyName("mutable")] bool Mutable,
        [property: JsonPropertyName("title")] string Title,
        [property: JsonPropertyName("body")] string Body,
        [property: JsonPropertyName("tag")] string? Tag,
        [property: JsonPropertyName("url")] string? Url
    );

    private sealed record DeclarativeNotification(
        [property: JsonPropertyName("title")] string Title,
        [property: JsonPropertyName("body")] string Body,
        [property: JsonPropertyName("tag")] string? Tag,
        [property: JsonPropertyName("navigate")] string Navigate,
        [property: JsonPropertyName("icon")] string Icon
    );
}
