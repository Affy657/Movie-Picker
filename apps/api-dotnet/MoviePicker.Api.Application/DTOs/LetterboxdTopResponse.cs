namespace MoviePicker.Api.Application.DTOs;

public sealed class LetterboxdTopResponse
{
    public bool Ready { get; init; }

    public DateTimeOffset? UpdatedAt { get; init; }

    public string Url { get; init; } = string.Empty;

    public IReadOnlyList<MovieShowcaseItemResponse> Items { get; init; } = [];
}
