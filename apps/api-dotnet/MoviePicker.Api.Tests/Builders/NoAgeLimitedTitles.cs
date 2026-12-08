using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Tests.Builders;

public sealed class NoAgeLimitedTitles : IAgeLimitedTitles
{
    public Task<IReadOnlyList<Movie>> LeaveOutOfTheDrawAsync(Event night, IReadOnlyList<Movie> movies, CancellationToken ct) =>
        Task.FromResult(movies);

    public Task<bool> IsAboveTheLimitAsync(Event night, Movie movie, CancellationToken ct) => Task.FromResult(false);
}
