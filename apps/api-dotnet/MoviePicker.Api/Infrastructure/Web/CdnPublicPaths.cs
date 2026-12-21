using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed record CdnPublicRoute(PathString ApiPath, string? Language);

public static class CdnPublicPaths
{
    public static readonly PathString Prefix = new("/cdn/v1");

    private static readonly PathString ApiPrefix = new("/" + ApiRoutePrefix.V1);
    private const string Posters = "posters";
    private const string Tmdb = "tmdb";
    private const string Movies = "movies";
    private const string People = "people";
    private const string Credits = "credits";

    private static readonly HashSet<string> PublicMovieReads =
        new(StringComparer.Ordinal) { "details", "backdrops", "trigger-warnings", "streaming-links", "letterboxd-rating" };

    public static CdnPublicRoute? Resolve(string method, PathString path)
    {
        if (!(HttpMethods.IsGet(method) || HttpMethods.IsHead(method)))
            return null;
        if (!path.StartsWithSegments(Prefix, StringComparison.Ordinal, out var rest) || !rest.HasValue)
            return null;

        var segments = rest.Value.Split('/', StringSplitOptions.None)[1..];
        if (segments.Any(segment => !IsPlainSegment(segment)))
            return null;

        return segments switch
        {
            [Posters, var key] => new CdnPublicRoute(ApiPrefix.Add("/" + Posters + "/" + key), null),
            [Posters, Tmdb, var size, var file] => new CdnPublicRoute(ApiPrefix.Add($"/{Posters}/{Tmdb}/{size}/{file}"), null),
            [var language, Movies, Tmdb, var id, var read] when IsCatalogLanguage(language) && IsId(id) && PublicMovieReads.Contains(read) =>
                new CdnPublicRoute(ApiPrefix.Add($"/{Movies}/{Tmdb}/{id}/{read}"), language),
            [var language, People, var id, Credits] when IsCatalogLanguage(language) && IsId(id) =>
                new CdnPublicRoute(ApiPrefix.Add($"/{People}/{id}/{Credits}"), language),
            _ => null
        };
    }

    private static bool IsPlainSegment(string segment) =>
        segment.Length > 0
        && segment != "."
        && segment != ".."
        && segment.All(c => char.IsAsciiLetterOrDigit(c) || c is '.' or '-' or '_');

    private static bool IsId(string segment) => segment.All(char.IsAsciiDigit);

    private static bool IsCatalogLanguage(string segment) =>
        CatalogLanguages.FromTag(segment) is { } language && language.TmdbCode() == segment;
}
