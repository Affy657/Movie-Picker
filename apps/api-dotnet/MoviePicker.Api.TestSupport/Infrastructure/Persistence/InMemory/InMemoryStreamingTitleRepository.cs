using System.Collections.Concurrent;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Persistence.InMemory;

public sealed class InMemoryStreamingTitleRepository : IStreamingTitleRepository
{
    private readonly ConcurrentDictionary<MovieListTitle, StreamingTitle> _store = new();

    public Task<IReadOnlyList<StreamingTitle>> ListAsync(IReadOnlyCollection<MovieListTitle> titles, CancellationToken ct = default)
    {
        IReadOnlyList<StreamingTitle> result = titles
            .Distinct()
            .Select(title => _store.TryGetValue(title, out var known) ? known : null)
            .OfType<StreamingTitle>()
            .ToList();
        return Task.FromResult(result);
    }

    public int Writes { get; private set; }

    public Task SaveAllAsync(IReadOnlyCollection<StreamingTitle> titles, CancellationToken ct = default)
    {
        Writes++;
        foreach (var title in titles)
            _store[new MovieListTitle(title.TmdbId, title.MediaType)] = title;
        return Task.CompletedTask;
    }
}
