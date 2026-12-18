using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Streaming;

namespace MoviePicker.Api.Application.Ports;

public interface IStreamingLinkSource
{
    Task<IReadOnlyList<StreamingOffer>?> FindAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default);
}
