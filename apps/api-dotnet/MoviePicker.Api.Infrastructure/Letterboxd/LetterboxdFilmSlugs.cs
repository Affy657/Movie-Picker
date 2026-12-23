using System.Globalization;
using System.Text;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Letterboxd;

public static class LetterboxdFilmSlugs
{
    public static IReadOnlyList<string> LikelyFor(LetterboxdRatedFilm film) =>
        [.. new[] { film.Title, film.OriginalTitle }
            .Select(SlugOf)
            .Where(slug => slug.Length > 0)
            .SelectMany(slug => film.Year is { } year ? new[] { slug, $"{slug}-{year}" } : [slug])
            .Distinct(StringComparer.Ordinal)];

    private static string SlugOf(string? title)
    {
        if (string.IsNullOrWhiteSpace(title))
            return string.Empty;

        var slug = new StringBuilder(title.Length);
        foreach (var c in title.Normalize(NormalizationForm.FormD).ToLowerInvariant())
        {
            if (char.IsAsciiLetterOrDigit(c))
                slug.Append(c);
            else if (char.IsLetterOrDigit(c))
                return string.Empty;
            else if (!IsDropped(c) && slug.Length > 0 && slug[^1] != '-')
                slug.Append('-');
        }
        return slug.ToString().TrimEnd('-');
    }

    private static bool IsDropped(char c) =>
        c is '.' or '\'' or '\u2019' or '\u00b7'
        || CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark;
}
