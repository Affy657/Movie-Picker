namespace MoviePicker.Api.Domain.Entities;

public sealed record StreamingTitle
{
    public int TmdbId { get; init; }
    public MovieMediaType MediaType { get; init; } = MovieMediaType.Movie;
    public IReadOnlyList<int> KnownProviderIds { get; init; } = [];
    public DateTimeOffset CheckedAt { get; init; }
}

public sealed record StreamingProvider(string Name, string? LogoPath);
