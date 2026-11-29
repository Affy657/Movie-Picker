using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Tests.Builders;

public sealed class NoHiddenAdultTitles : IHiddenAdultTitles
{
    public Task<IReadOnlyList<Movie>> LeaveOutOfTheDrawAsync(Event night, IReadOnlyList<Movie> movies, CancellationToken ct) =>
        Task.FromResult(movies);

    public Task<bool> IsHiddenAsync(Event night, Movie movie, CancellationToken ct) => Task.FromResult(false);
}
