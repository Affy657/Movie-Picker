using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.DTOs;

public sealed class FriendGroupWatchlistResponse
{
    public string GroupId { get; init; } = string.Empty;
    public string GroupName { get; init; } = string.Empty;
    public FriendGroupRole Role { get; init; }
    public IReadOnlyList<MovieListItemResponse> Items { get; init; } = [];
}

public sealed class FriendGroupWatchlistSummaryResponse
{
    public string GroupId { get; init; } = string.Empty;
    public string GroupName { get; init; } = string.Empty;
    public int ItemCount { get; init; }
    public bool ContainsMovie { get; init; }
}

public sealed class FriendGroupWatchlistsResponse
{
    public IReadOnlyList<FriendGroupWatchlistSummaryResponse> Items { get; init; } = [];
}

public sealed class FriendGroupSharedWishResponse
{
    public int TmdbId { get; init; }
    public MovieMediaType MediaType { get; init; }
    public string Title { get; init; } = string.Empty;
    public string Year { get; init; } = string.Empty;
    public string? PosterPath { get; init; }
    public double? VoteAverage { get; init; }
    public int? RuntimeMinutes { get; init; }
    public IReadOnlyList<int> GenreIds { get; init; } = [];
    public IReadOnlyList<string> MemberIds { get; init; } = [];
    public bool InGroupWatchlist { get; init; }
}

public sealed class FriendGroupSharedWishesResponse
{
    public IReadOnlyList<FriendGroupSharedWishResponse> Items { get; init; } = [];
}
