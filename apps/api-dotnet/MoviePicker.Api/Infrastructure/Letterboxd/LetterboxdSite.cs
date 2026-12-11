using System.Net;
using System.Text.RegularExpressions;

namespace MoviePicker.Api.Infrastructure.Letterboxd;

internal static partial class LetterboxdSite
{
    public const string Host = "letterboxd.com";
    public const string QuotaSubject = "outbound";

    public static readonly Uri Root = new($"https://{Host}/");

    public static bool IsRedirect(HttpStatusCode status) =>
        status is HttpStatusCode.MovedPermanently
            or HttpStatusCode.Found
            or HttpStatusCode.SeeOther
            or HttpStatusCode.TemporaryRedirect
            or HttpStatusCode.PermanentRedirect;

    public static Uri? FilmPageOf(Uri requestUri, Uri? location)
    {
        if (location is null)
            return null;
        var target = location.IsAbsoluteUri ? location : new Uri(requestUri, location);
        return target.Scheme == Uri.UriSchemeHttps
            && string.Equals(target.Host, Host, StringComparison.OrdinalIgnoreCase)
            && FilmPath().IsMatch(target.AbsolutePath)
            && string.IsNullOrEmpty(target.Query)
                ? new Uri(Root, target.AbsolutePath)
                : null;
    }

    [GeneratedRegex(@"^/film/[a-z0-9-]+/\z", RegexOptions.CultureInvariant, matchTimeoutMilliseconds: 1000)]
    private static partial Regex FilmPath();
}
