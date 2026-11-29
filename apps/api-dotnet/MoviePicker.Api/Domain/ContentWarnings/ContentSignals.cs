namespace MoviePicker.Api.Domain.ContentWarnings;

public sealed record ContentSignals(
    IReadOnlyDictionary<string, string> RatingsByRegion,
    IReadOnlyList<int> GenreIds,
    IReadOnlyList<string> Keywords);
