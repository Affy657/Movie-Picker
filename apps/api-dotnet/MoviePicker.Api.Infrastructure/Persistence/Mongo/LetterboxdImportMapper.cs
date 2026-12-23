using System.Globalization;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.Mongo;

internal static class LetterboxdImportMapper
{
    private const string DayFormat = "yyyy-MM-dd";

    public static LetterboxdImportDocument ToDocument(LetterboxdBackgroundImport import) => new()
    {
        Id = import.Id,
        UserId = import.UserId,
        Kind = import.Kind,
        Automatic = import.Automatic,
        Username = import.Username,
        Status = import.Status,
        Phase = import.Phase,
        Films = ToDocuments(import.Films),
        Done = import.Done,
        Total = import.Total,
        Lists = ToDocuments(import.Lists),
        Step = import.Step,
        Attempts = import.Attempts,
        LeaseUntil = import.LeaseUntil?.UtcDateTime,
        NextAttemptAt = import.NextAttemptAt?.UtcDateTime,
        Error = import.Error,
        StartedAt = import.StartedAt.UtcDateTime,
        UpdatedAt = import.UpdatedAt.UtcDateTime,
        FinishedAt = import.FinishedAt?.UtcDateTime
    };

    public static LetterboxdBackgroundImport ToImport(LetterboxdImportDocument document) => new()
    {
        Id = document.Id,
        UserId = document.UserId,
        Kind = document.Kind,
        Automatic = document.Automatic,
        Username = document.Username,
        Status = document.Status,
        Phase = document.Phase,
        Films = [.. document.Films.Select(ToFilm)],
        Done = document.Done,
        Total = document.Total,
        Lists = [.. document.Lists.Select(ToTally)],
        Step = document.Step,
        Attempts = document.Attempts,
        LeaseUntil = Instant(document.LeaseUntil),
        NextAttemptAt = Instant(document.NextAttemptAt),
        Error = document.Error,
        StartedAt = new DateTimeOffset(document.StartedAt, TimeSpan.Zero),
        UpdatedAt = new DateTimeOffset(document.UpdatedAt, TimeSpan.Zero),
        FinishedAt = Instant(document.FinishedAt)
    };

    public static List<LetterboxdQueuedFilmDocument> ToDocuments(IEnumerable<LetterboxdQueuedFilm> films) =>
        [.. films.Select(film => new LetterboxdQueuedFilmDocument
        {
            RowIndex = film.RowIndex,
            Target = film.Target,
            Title = film.Title,
            Year = film.Year,
            Slug = film.Slug.Length == 0 ? null : film.Slug,
            Rating = film.Rating,
            WatchedOn = ToText(film.WatchedOn),
            TmdbId = film.TmdbId,
            KeepOnWatchlist = film.KeepOnWatchlist
        })];

    public static List<LetterboxdListTallyDocument> ToDocuments(IEnumerable<LetterboxdListTally> lists) =>
        [.. lists.Select(list => new LetterboxdListTallyDocument
        {
            Target = list.Target,
            Requested = list.Requested,
            Added = list.Added,
            Removed = list.Removed,
            AlreadyPresent = list.AlreadyPresent,
            UnmatchedTitles = [.. list.UnmatchedTitles],
            PendingChoices = [.. list.PendingChoices.Select(ToDocument)],
            DepartedSlugs = [.. list.DepartedSlugs],
            TotalOnLetterboxd = list.TotalOnLetterboxd,
            TotalTruncated = list.TotalTruncated,
            Partial = list.Partial,
            Error = list.Error
        })];

    private static LetterboxdPendingChoiceDocument ToDocument(LetterboxdImportRowResponse choice) => new()
    {
        RowIndex = choice.RowIndex,
        Title = choice.Title,
        Year = choice.Year,
        Slug = string.IsNullOrEmpty(choice.LetterboxdSlug) ? null : choice.LetterboxdSlug,
        Rating = choice.Rating,
        WatchedOn = ToText(choice.WatchedOn),
        Candidates = [.. choice.Candidates.Select(candidate => new LetterboxdCandidateDocument
        {
            TmdbId = candidate.TmdbId,
            MediaType = candidate.MediaType,
            Title = candidate.Title,
            Year = candidate.Year,
            PosterPath = candidate.PosterPath,
            VoteAverage = candidate.VoteAverage,
            GenreIds = [.. candidate.GenreIds],
            RuntimeMinutes = candidate.RuntimeMinutes
        })]
    };

    private static LetterboxdQueuedFilm ToFilm(LetterboxdQueuedFilmDocument film) => new(
        film.RowIndex,
        film.Target,
        film.Title,
        film.Year,
        film.Slug ?? string.Empty,
        film.Rating,
        ToDay(film.WatchedOn),
        film.TmdbId,
        film.KeepOnWatchlist);

    private static LetterboxdListTally ToTally(LetterboxdListTallyDocument list) => new(list.Target)
    {
        Requested = list.Requested,
        Added = list.Added,
        Removed = list.Removed,
        AlreadyPresent = list.AlreadyPresent,
        UnmatchedTitles = list.UnmatchedTitles,
        PendingChoices = [.. list.PendingChoices.Select(choice => ToChoice(choice, list.Target))],
        DepartedSlugs = list.DepartedSlugs,
        TotalOnLetterboxd = list.TotalOnLetterboxd,
        TotalTruncated = list.TotalTruncated,
        Partial = list.Partial,
        Error = list.Error
    };

    private static LetterboxdImportRowResponse ToChoice(LetterboxdPendingChoiceDocument choice, LetterboxdImportTarget target) => new()
    {
        RowIndex = choice.RowIndex,
        Title = choice.Title,
        Year = choice.Year,
        LetterboxdSlug = choice.Slug,
        Target = target,
        Rating = choice.Rating,
        WatchedOn = ToDay(choice.WatchedOn),
        Candidates = [.. choice.Candidates.Select(candidate => new LetterboxdImportCandidateResponse
        {
            TmdbId = candidate.TmdbId,
            MediaType = candidate.MediaType,
            Title = candidate.Title,
            Year = candidate.Year,
            PosterPath = candidate.PosterPath,
            VoteAverage = candidate.VoteAverage,
            GenreIds = candidate.GenreIds,
            RuntimeMinutes = candidate.RuntimeMinutes
        })]
    };

    private static string? ToText(DateOnly? day) => day?.ToString(DayFormat, CultureInfo.InvariantCulture);

    private static DateOnly? ToDay(string? day) =>
        DateOnly.TryParseExact(day, DayFormat, CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsed) ? parsed : null;

    private static DateTimeOffset? Instant(DateTime? at) => at is { } value ? new DateTimeOffset(value, TimeSpan.Zero) : null;
}
