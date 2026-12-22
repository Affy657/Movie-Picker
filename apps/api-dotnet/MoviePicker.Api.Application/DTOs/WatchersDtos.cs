using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.DTOs;

public sealed class NightWatchersResponse
{
    public IReadOnlyList<NightTitleWatchersResponse> Titles { get; init; } = [];
}

public sealed class NightTitleWatchersResponse
{
    public int TmdbId { get; init; }
    public MovieMediaType MediaType { get; init; }
    public IReadOnlyList<string> ParticipantIds { get; init; } = [];
}

public sealed class FriendsWatchedResponse
{
    public IReadOnlyList<FriendWatchedResponse> Friends { get; init; } = [];
}

public sealed class FriendWatchedResponse
{
    public string Handle { get; init; } = string.Empty;
    public string DisplayName { get; init; } = string.Empty;
    public string AvatarId { get; init; } = string.Empty;
    public AvatarFrame? AvatarFrame { get; init; }
    public int? Rating { get; init; }
}
