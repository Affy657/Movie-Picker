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
