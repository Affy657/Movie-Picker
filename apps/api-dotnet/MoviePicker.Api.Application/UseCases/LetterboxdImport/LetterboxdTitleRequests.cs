using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public static class LetterboxdTitleRequests
{
    public static AddWatchlistItemRequest ToWatchlist(TmdbSearchItem item, string? slug = null) => new()
    {
        TmdbId = item.Id,
        MediaType = item.MediaType,
        Title = item.Title,
        Year = item.Year,
        PosterPath = item.PosterPath,
        VoteAverage = item.VoteAverage,
        GenreIds = item.GenreIds,
        LetterboxdSlug = slug
    };

    public static LetterboxdWatchedSelectionRequest ToWatched(
        TmdbSearchItem item,
        int? rating,
        DateOnly? watchedOn,
        string? slug = null) => new()
        {
            TmdbId = item.Id,
            MediaType = item.MediaType,
            Title = item.Title,
            Year = item.Year,
            PosterPath = item.PosterPath,
            VoteAverage = item.VoteAverage,
            GenreIds = item.GenreIds,
            LetterboxdSlug = slug,
            Rating = rating,
            WatchedOn = watchedOn
        };
}
