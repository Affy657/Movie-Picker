using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application.DTOs;

public sealed class PersonResponse
{
    public int Id { get; init; }
    public string Name { get; init; } = string.Empty;
    public string? ProfileUrl { get; init; }
    public bool Directs { get; init; }
    public string? KnownFor { get; init; }

    public static PersonResponse From(TmdbPerson person) => new()
    {
        Id = person.Id,
        Name = person.Name,
        ProfileUrl = person.ProfileUrl,
        Directs = person.Directs,
        KnownFor = person.KnownFor
    };
}

public sealed class PeopleSearchResponse
{
    public IReadOnlyList<PersonResponse> People { get; init; } = [];
}

public sealed class PersonCreditsResponse
{
    public PersonResponse Person { get; init; } = new();
    public IReadOnlyList<MovieSearchItemResponse> Credits { get; init; } = [];
}

public sealed class CachedPersonCredits
{
    public PersonCreditsResponse? Credits { get; init; }
}
