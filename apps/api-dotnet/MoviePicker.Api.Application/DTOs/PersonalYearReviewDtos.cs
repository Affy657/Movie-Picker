namespace MoviePicker.Api.Application.DTOs;

public sealed class PersonalYearReviewResponse : IYearReviewWithPeople
{
    public int Year { get; init; }
    public YearReviewPersonResponse Me { get; init; } = new();
    public int NightCount { get; init; }
    public int FilmCount { get; init; }
    public int? RuntimeMinutes { get; init; }
    public IReadOnlyList<YearReviewFilmResponse> Films { get; init; } = [];
    public YearReviewRatedFilmResponse? Best { get; init; }
    public YearReviewRatedFilmResponse? Worst { get; init; }
    public YearReviewContrarianResponse? Contrarian { get; init; }
    public IReadOnlyList<YearReviewCompanionResponse> Companions { get; init; } = [];

    public IEnumerable<YearReviewPersonResponse> PeopleShown() => Companions.Prepend(Me);
}

public sealed class YearReviewRatedFilmResponse
{
    public YearReviewFilmResponse Film { get; init; } = new();
    public int Rating { get; init; }
}

public sealed class YearReviewContrarianResponse
{
    public YearReviewFilmResponse Film { get; init; } = new();
    public int Rating { get; init; }
    public double OthersAverage { get; init; }
}

public sealed class YearReviewCompanionResponse : YearReviewPersonResponse
{
    public int NightCount { get; init; }
}
