using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.DTOs;

public sealed class GroupYearReviewResponse : IYearReviewWithPeople
{
    public int Year { get; init; }
    public string GroupName { get; init; } = string.Empty;
    public IReadOnlyList<YearReviewPersonResponse> Members { get; init; } = [];
    public int NightCount { get; init; }
    public int FilmCount { get; init; }
    public int? RuntimeMinutes { get; init; }
    public IReadOnlyList<YearReviewFilmResponse> Films { get; init; } = [];
    public YearReviewFilmResponse? Best { get; init; }
    public YearReviewFilmResponse? Worst { get; init; }
    public IReadOnlyList<YearReviewProposerResponse> TopProposers { get; init; } = [];
    public YearReviewSplitResponse? MostDivisive { get; init; }
    public IReadOnlyList<YearReviewFilmResponse> Agreed { get; init; } = [];
    public IReadOnlyList<YearReviewCompanionResponse> Regulars { get; init; } = [];
    public string? ShareSlug { get; init; }

    public IEnumerable<YearReviewPersonResponse> PeopleShown() =>
        Members.Concat(TopProposers).Concat(Regulars);

    public GroupYearReviewResponse SharedAs(string? slug) => Copy(slug, keepAccountIds: true);

    public GroupYearReviewResponse WithoutAccountIds() => Copy(null, keepAccountIds: false);

    private GroupYearReviewResponse Copy(string? slug, bool keepAccountIds) => new()
    {
        Year = Year,
        GroupName = GroupName,
        Members = Members.Select(person => new YearReviewPersonResponse
        {
            UserId = keepAccountIds ? person.UserId : null,
            DisplayName = person.DisplayName,
            AvatarId = person.AvatarId
        }).ToList(),
        NightCount = NightCount,
        FilmCount = FilmCount,
        RuntimeMinutes = RuntimeMinutes,
        Films = Films,
        Best = Best,
        Worst = Worst,
        TopProposers = TopProposers.Select(person => new YearReviewProposerResponse
        {
            UserId = keepAccountIds ? person.UserId : null,
            DisplayName = person.DisplayName,
            AvatarId = person.AvatarId,
            WinningCount = person.WinningCount
        }).ToList(),
        MostDivisive = MostDivisive,
        Agreed = Agreed,
        Regulars = Regulars.Select(person => new YearReviewCompanionResponse
        {
            UserId = keepAccountIds ? person.UserId : null,
            DisplayName = person.DisplayName,
            AvatarId = person.AvatarId,
            NightCount = person.NightCount
        }).ToList(),
        ShareSlug = slug
    };
}

public interface IYearReviewWithPeople
{
    IEnumerable<YearReviewPersonResponse> PeopleShown();
}

public class YearReviewPersonResponse
{
    public string? UserId { get; set; }
    public string DisplayName { get; set; } = string.Empty;
    public string? AvatarId { get; set; }
}

public sealed class YearReviewProposerResponse : YearReviewPersonResponse
{
    public int WinningCount { get; init; }
}

public sealed class YearReviewFilmResponse
{
    public string MovieId { get; init; } = string.Empty;
    public int TmdbId { get; init; }
    public MovieMediaType MediaType { get; init; }
    public string Title { get; init; } = string.Empty;
    public string Year { get; init; } = string.Empty;
    public string? PosterPath { get; init; }
    public IReadOnlyList<int> GenreIds { get; init; } = [];
    public string NightDate { get; init; } = string.Empty;
    public string? ProposerName { get; init; }
    public double? AverageRating { get; init; }
    public int RatingCount { get; init; }
}

public sealed class YearReviewSplitResponse
{
    public YearReviewFilmResponse Film { get; init; } = new();
    public IReadOnlyList<int> Ratings { get; init; } = [];
}

public sealed class YearReviewShareResponse
{
    public string Slug { get; init; } = string.Empty;
}

public sealed class YearReviewYearsResponse
{
    public IReadOnlyList<int> Years { get; init; } = [];
}
