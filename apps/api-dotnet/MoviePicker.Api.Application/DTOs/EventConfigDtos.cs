using System.ComponentModel.DataAnnotations;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.DTOs;

public sealed class ImposedThemeRequest
{
    public IReadOnlyList<int> GenreIds { get; init; } = [];
    public int? YearFrom { get; init; }
    public int? YearTo { get; init; }
    public int? PersonId { get; init; }
}

public sealed class ImposedThemeResponse
{
    public IReadOnlyList<int> GenreIds { get; init; } = [];
    public int? YearFrom { get; init; }
    public int? YearTo { get; init; }
    public ImposedPersonResponse? Person { get; init; }

    public static ImposedThemeResponse? From(ImposedTheme? theme) => theme is null
        ? null
        : new ImposedThemeResponse
        {
            GenreIds = theme.GenreIds,
            YearFrom = theme.YearFrom,
            YearTo = theme.YearTo,
            Person = ImposedPersonResponse.From(theme.Person)
        };
}

public sealed class ImposedPersonResponse
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? ProfileUrl { get; init; }
    public bool Directs { get; init; }
    public IReadOnlyList<int> MovieIds { get; init; } = [];
    public IReadOnlyList<int> SeriesIds { get; init; } = [];

    public static ImposedPersonResponse? From(ImposedPerson? person) => person is null
        ? null
        : new ImposedPersonResponse
        {
            Id = person.Id,
            Name = person.Name,
            ProfileUrl = person.ProfileUrl,
            Directs = person.Directs,
            MovieIds = person.MovieIds,
            SeriesIds = person.SeriesIds
        };
}

public sealed class EventConfigResponse
{
    public string? Theme { get; init; }
    public int? ThemeColor { get; init; }
    public int? MaxProposalsPerParticipant { get; init; }

    public int? MaxParticipants { get; init; }

    public int? MaxVotesPerParticipant { get; init; }

    public WheelMode WheelMode { get; init; }

    public bool RichSharePreview { get; init; }
    public bool AllowSeries { get; init; }
    public bool AnonymousProposals { get; init; }
    public bool LetterboxdRatings { get; init; }
    public bool HideAdultTitles { get; init; }
    public int? MaxAgeRating { get; init; }
    public ImposedThemeResponse? ImposedTheme { get; init; }

    public int WinnerCount { get; init; }

    public RecurrenceFrequency? Recurrence { get; init; }
    public bool HasNextOccurrence { get; init; }
    public string? GroupId { get; init; }

    public static EventConfigResponse FromEvent(Event evt)
    {
        var c = evt.Config;
        return new EventConfigResponse
        {
            Theme = c?.Theme,
            ThemeColor = c?.ThemeColor,
            MaxProposalsPerParticipant = c?.MaxProposalsPerParticipant,
            MaxParticipants = c?.MaxParticipants,
            MaxVotesPerParticipant = c?.MaxVotesPerParticipant,
            WheelMode = c?.WheelMode ?? EventConfig.SavedWithoutSettings.WheelMode,
            RichSharePreview = c?.RichSharePreview ?? EventConfig.SavedWithoutSettings.RichSharePreview,
            AllowSeries = c?.AllowSeries ?? false,
            AnonymousProposals = c?.AnonymousProposals ?? false,
            LetterboxdRatings = c?.LetterboxdRatings ?? false,
            HideAdultTitles = evt.LimitsAgeRating,
            MaxAgeRating = evt.MaxAgeRating,
            ImposedTheme = ImposedThemeResponse.From(c?.ImposedTheme),
            WinnerCount = evt.TargetWinnerCount,
            Recurrence = evt.Recurrence,
            HasNextOccurrence = !string.IsNullOrEmpty(evt.NextOccurrenceEventId),
            GroupId = string.IsNullOrEmpty(evt.GroupId) ? null : evt.GroupId
        };
    }
}

public sealed class EventLimitsResponse
{
    public static readonly EventLimitsResponse Current = new()
    {
        MaxParticipants = EventConfig.MaxParticipantsCap,
        MaxProposalsPerParticipant = EventConfig.MaxProposalsPerParticipantCap
    };

    public int MaxParticipants { get; init; }

    public int MaxProposalsPerParticipant { get; init; }
}

public sealed class PatchEventConfigRequest
{
    public string? Title { get; init; }
    public string? Theme { get; init; }
    public int? ThemeColor { get; init; }
    public bool? ClearThemeColor { get; init; }

    public int? MaxProposalsPerParticipant { get; init; }

    public int? MaxParticipants { get; init; }

    public int? MaxVotesPerParticipant { get; init; }

    public WheelMode? WheelMode { get; init; }

    public bool? RichSharePreview { get; init; }
    public bool? AllowSeries { get; init; }
    public bool? AnonymousProposals { get; init; }
    public bool? LetterboxdRatings { get; init; }
    public bool? HideAdultTitles { get; init; }
    public int? MaxAgeRating { get; init; }
    public bool? ClearMaxAgeRating { get; init; }
    public ImposedThemeRequest? ImposedTheme { get; init; }

    public int? WinnerCount { get; init; }

    public RecurrenceFrequency? Recurrence { get; init; }
    public bool? ClearRecurrence { get; init; }

    [MaxLength(64)]
    public string? GroupId { get; init; }
    public bool? ClearGroup { get; init; }

    public string? Date { get; init; }
    public string? Time { get; init; }

    public bool? NotifyParticipantsOfDateChange { get; init; }
}
