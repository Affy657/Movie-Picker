using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.TriggerWarnings;

namespace MoviePicker.Api.Infrastructure.DoesTheDogDie;

public sealed class StubTriggerWarningSource : ITriggerWarningSource
{
    private const int OtherStubFilmId = 999_002;

    private static readonly TriggerWarning[] OtherStubFilmWarnings = [TriggerWarning.AnimalDeath, TriggerWarning.FlashingLights];

    public Task<IReadOnlyList<TriggerWarning>?> FindAsync(int tmdbId, MovieMediaType mediaType, CancellationToken ct = default) =>
        Task.FromResult<IReadOnlyList<TriggerWarning>?>(
            tmdbId == OtherStubFilmId && mediaType == MovieMediaType.Movie ? OtherStubFilmWarnings : []);
}
