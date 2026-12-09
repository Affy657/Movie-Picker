using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Shared;

public interface IAgeLimitedTitles
{
    Task<IReadOnlyList<Movie>> LeaveOutOfTheDrawAsync(Event night, IReadOnlyList<Movie> movies, CancellationToken ct);

    Task<bool> IsAboveTheLimitAsync(Event night, Movie movie, CancellationToken ct);
}
