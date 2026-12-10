namespace MoviePicker.Api.Application.DTOs;

public sealed class LetterboxdRatingResponse
{
    public LetterboxdRatingDto? Rating { get; init; }
}

public sealed class LetterboxdRatingDto
{
    public double Average { get; init; }

    public int Count { get; init; }

    public string Url { get; init; } = string.Empty;
}
