namespace MoviePicker.Api.Application;

public static class EmailLocales
{
    public static bool IsEnglish(string? locale) =>
        string.Equals(locale?.Trim(), "en", StringComparison.OrdinalIgnoreCase);
}
