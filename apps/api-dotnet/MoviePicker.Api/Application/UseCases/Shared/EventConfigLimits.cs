using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Shared;

public static class EventConfigLimits
{
    public static int? ResolveLimit(int value, int? cap, string field)
    {
        if (value < 0)
            throw Errors.ConfigLimitInvalid(field);

        if (cap.HasValue && value > cap.Value)
            throw Errors.ConfigLimitOutOfRange(field, cap.Value);

        return value == 0 ? null : value;
    }

    public static int ResolveWinnerCount(int value)
    {
        if (value < EventConfig.DefaultWinnerCount || value > EventConfig.WinnerCountCap)
            throw Errors.WinnerCountOutOfRange(EventConfig.DefaultWinnerCount, EventConfig.WinnerCountCap);

        return value;
    }

    public static ImposedTheme? ResolveImposedTheme(ImposedThemeRequest? requested)
    {
        if (requested is null)
            return null;

        var theme = new ImposedTheme
        {
            GenreIds = [.. (requested.GenreIds ?? []).Distinct()],
            YearFrom = requested.YearFrom,
            YearTo = requested.YearTo
        };

        if (!IsValid(theme))
            throw Errors.ImposedThemeInvalid();

        return theme.IsEmpty ? null : theme;
    }

    private static bool IsValid(ImposedTheme theme) =>
        theme.GenreIds.Count <= ImposedTheme.MaxGenres
        && theme.GenreIds.All(ImposedTheme.FilmGenreIds.Contains)
        && IsYearInRange(theme.YearFrom)
        && IsYearInRange(theme.YearTo)
        && !(theme.YearFrom > theme.YearTo);

    private static bool IsYearInRange(int? year) =>
        year is null or (>= ImposedTheme.EarliestYear and <= ImposedTheme.LatestYear);

    public static string? NormalizeTheme(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;

        var theme = raw.Trim();
        if (theme.Length > EventConfig.ThemeMaxLength)
            throw Errors.EventThemeTooLong(EventConfig.ThemeMaxLength);

        return theme;
    }
}
