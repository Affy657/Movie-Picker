using System.ComponentModel;
using System.Text.Json.Nodes;
using Microsoft.Extensions.Options;
using ModelContextProtocol.Protocol;
using ModelContextProtocol.Server;
using MoviePicker.Api.Configuration;

namespace MoviePicker.Api.Infrastructure.Assistants.Mcp;

[McpServerResourceType]
public sealed class AssistantApp(IOptions<MoviePickerOptions> options)
{
    public const string UiScheme = "ui";
    public const string ResourceUri = UiScheme + "://movie-picker/app.html";
    public const string MimeType = "text/html;profile=mcp-app";
    public const string CardMeta = $$"""{"resourceUri":"{{ResourceUri}}"}""";
    public const string CardOnlyMeta = $$"""{"resourceUri":"{{ResourceUri}}","visibility":["app"]}""";
    public const string EmbeddedHtmlName = "MoviePicker.Api.Assistants.App.html";

    private const string TmdbImages = "https://image.tmdb.org";

    private static readonly Lazy<string> Html = new(LoadHtml);

    [McpServerResource(UriTemplate = ResourceUri, Name = "movie_picker_app", Title = "Movie Picker", MimeType = MimeType)]
    [Description("The Movie Picker cards shown for a movie night and for movie search results.")]
    public ResourceContents Read() => new TextResourceContents
    {
        Uri = ResourceUri,
        MimeType = MimeType,
        Text = Html.Value,
        Meta = new JsonObject
        {
            ["ui"] = new JsonObject
            {
                ["csp"] = new JsonObject { ["resourceDomains"] = new JsonArray(options.Value.ResolvedApiBaseUrl(), TmdbImages) },
                ["prefersBorder"] = false
            }
        }
    };

    private static string LoadHtml()
    {
        using var stream = typeof(AssistantApp).Assembly.GetManifestResourceStream(EmbeddedHtmlName)
            ?? throw new InvalidOperationException($"The embedded resource {EmbeddedHtmlName} is missing.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
}
