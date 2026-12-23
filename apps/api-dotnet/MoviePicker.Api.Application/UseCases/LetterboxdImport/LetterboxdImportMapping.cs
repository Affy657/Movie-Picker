using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public static class LetterboxdImportMapping
{
    public static LetterboxdImportResponse ToResponse(this LetterboxdBackgroundImport import, DateTimeOffset now)
    {
        var abandoned = LetterboxdImportStarter.IsAbandoned(import, now);
        return new LetterboxdImportResponse
        {
            Id = import.Id,
            Kind = import.Kind,
            Automatic = import.Automatic,
            Status = abandoned ? LetterboxdImportStatus.Failed : import.Status,
            Phase = import.Phase,
            Done = import.Done,
            Total = import.Total,
            Error = abandoned ? ErrorCodes.LetterboxdSyncUnavailable : import.Error,
            Lists = [.. import.Lists.Select(list => ToResponse(list, import.FinishedAt))],
            StartedAt = import.StartedAt,
            FinishedAt = import.FinishedAt
        };
    }

    private static LetterboxdListSyncResponse ToResponse(LetterboxdListTally list, DateTimeOffset? finishedAt) => new()
    {
        Target = list.Target,
        Added = list.Added,
        Removed = list.Removed,
        AlreadyPresent = list.AlreadyPresent,
        UnmatchedTitles = list.UnmatchedTitles,
        PendingChoices = list.PendingChoices,
        TotalOnLetterboxd = list.TotalOnLetterboxd,
        TotalTruncated = list.TotalTruncated,
        Partial = list.Partial,
        Incomplete = list.Error is not null,
        LastSyncAt = finishedAt,
        Error = list.Error
    };
}
