using Microsoft.Extensions.Caching.Memory;
using Moq;
using MoviePicker.Api.Application.Caching;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.TriggerWarnings;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.TriggerWarnings;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.TriggerWarnings;

public sealed class GetTriggerWarningsHandlerTests
{
    private const int TmdbId = 22660;

    private readonly Mock<ITriggerWarningSource> _source = new();
    private readonly Mock<ISharedCache> _shared = new();
    private readonly MemoryCache _memory = new(new MemoryCacheOptions());

    private GetTriggerWarningsHandler Build() =>
        new(_source.Object, new SharedCacheReadThrough(_memory, _shared.Object, new SingleFlight()));

    private void SourceAnswers(IReadOnlyList<TriggerWarning>? warnings) =>
        _source.Setup(s => s.FindAsync(TmdbId, MovieMediaType.Movie, It.IsAny<CancellationToken>())).ReturnsAsync(warnings);

    [Fact]
    public async Task HandleAsync_ReturnsTheWarningsOfTheSource()
    {
        SourceAnswers([TriggerWarning.AnimalDeath]);

        var response = await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        Assert.Equal([TriggerWarning.AnimalDeath], response.Warnings);
    }

    [Fact]
    public async Task HandleAsync_KeepsTheAnswerForAMonth()
    {
        SourceAnswers([TriggerWarning.Suicide]);

        await Build().HandleAsync(TmdbId, MovieMediaType.Movie);
        await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        _source.Verify(s => s.FindAsync(TmdbId, MovieMediaType.Movie, It.IsAny<CancellationToken>()), Times.Once);
        _shared.Verify(c => c.SetAsync(
            "trigger-warnings-v1:movie:22660",
            It.IsAny<TriggerWarningsResponse>(),
            TimeSpan.FromDays(30),
            It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_TitleWithoutWarning_IsKeptToo()
    {
        SourceAnswers([]);

        var response = await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        Assert.Empty(response.Warnings);
        _shared.Verify(c => c.SetAsync(
            It.IsAny<string>(), It.IsAny<TriggerWarningsResponse>(), TimeSpan.FromDays(30), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task HandleAsync_SourceUnavailable_GivesNoWarningAndIsNotShared()
    {
        SourceAnswers(null);

        var response = await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        Assert.Empty(response.Warnings);
        _shared.Verify(c => c.SetAsync(
            It.IsAny<string>(), It.IsAny<TriggerWarningsResponse>(), It.IsAny<TimeSpan>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task HandleAsync_SeriesAndFilmsAreKeptApart()
    {
        _source.Setup(s => s.FindAsync(TmdbId, MovieMediaType.Tv, It.IsAny<CancellationToken>())).ReturnsAsync([TriggerWarning.Vomiting]);
        SourceAnswers([TriggerWarning.Suicide]);

        var series = await Build().HandleAsync(TmdbId, MovieMediaType.Tv);
        var film = await Build().HandleAsync(TmdbId, MovieMediaType.Movie);

        Assert.Equal([TriggerWarning.Vomiting], series.Warnings);
        Assert.Equal([TriggerWarning.Suicide], film.Warnings);
    }
}
