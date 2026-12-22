using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.ContentWarnings;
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

    public static int? ResolveMaxAgeRating(AgeLimitChange change, int? current)
    {
        if (change.Clear)
            return null;
        if (change.Requested is { } limit)
            return AgeRating.IsHostLimit(limit) ? limit : throw Errors.MaxAgeRatingInvalid();
        return change.LegacyHideAdultTitles switch
        {
            true => current ?? AgeRating.NoAdultTitles,
            false => null,
            null => current
        };
    }

    public static ImposedTheme CheckedImposedTheme(ImposedThemeRequest requested)
    {
        var theme = new ImposedTheme
        {
            GenreIds = [.. (requested.GenreIds ?? []).Distinct()],
            YearFrom = requested.YearFrom,
            YearTo = requested.YearTo
        };

        if (!IsValid(theme) || requested.PersonId is <= 0)
            throw Errors.ImposedThemeInvalid();

        return theme;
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

public readonly record struct AgeLimitChange(int? Requested, bool Clear, bool? LegacyHideAdultTitles);
