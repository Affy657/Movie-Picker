using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application.UseCases.Watchers;

public interface IGetNightWatchersHandler
{
    Task<NightWatchersResponse> HandleAsync(
        string slug,
        IReadOnlyCollection<MovieListTitle> titles,
        CancellationToken ct = default);
}
