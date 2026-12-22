using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.Ports;

public interface IStreamingTitleRepository
{
    Task<IReadOnlyList<StreamingTitle>> ListAsync(IReadOnlyCollection<MovieListTitle> titles, CancellationToken ct = default);

    Task SaveAsync(StreamingTitle title, CancellationToken ct = default);
}
