using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.TriggerWarnings;

namespace MoviePicker.Api.Application.Ports;

public interface ITriggerWarningSource
{
    Task<IReadOnlyList<TriggerWarning>?> FindAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default);
}
