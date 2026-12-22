namespace MoviePicker.Api.Application.DTOs;

public sealed class LetterboxdTopRanksResponse
{
    public bool Ready { get; init; }

    public IReadOnlyList<LetterboxdTopRankResponse> Ranks { get; init; } = [];
}

public sealed class LetterboxdTopRankResponse
{
    public int Id { get; init; }

    public int Rank { get; init; }
}
