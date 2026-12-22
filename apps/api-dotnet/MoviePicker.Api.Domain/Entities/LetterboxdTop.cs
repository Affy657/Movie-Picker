namespace MoviePicker.Api.Domain.Entities;

public sealed record LetterboxdTopTitle(string Title, string? PosterPath);

public sealed record LetterboxdTopFilm
{
    public int TmdbId { get; init; }
    public string Year { get; init; } = string.Empty;
    public double? VoteAverage { get; init; }
    public int? RuntimeMinutes { get; init; }
    public IReadOnlyList<int> GenreIds { get; init; } = [];
    public LetterboxdTopTitle French { get; init; } = new(string.Empty, null);
    public LetterboxdTopTitle English { get; init; } = new(string.Empty, null);
}

public sealed record LetterboxdFilmRecord(string Slug, LetterboxdTopFilm? Film, DateTimeOffset CheckedAt);

public sealed record LetterboxdTopEntry(int Rank, string Slug, LetterboxdTopFilm Film);

public sealed record LetterboxdTopRanking(
    DateTimeOffset? ListUpdatedAt,
    DateTimeOffset RefreshedAt,
    IReadOnlyList<LetterboxdTopEntry> Entries)
{
    public const int Size = 500;
    public const string ListId = "top-500";
    public const string ListName = "Top 500 Letterboxd";

    private const string SiteHost = "letterboxd.com";
    private const string ListPath = "official/list/letterboxds-top-500-films/";

    public static readonly string ListUrl = $"https://{SiteHost}/{ListPath}";
}
