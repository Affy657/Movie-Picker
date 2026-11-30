using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.TriggerWarnings;
using MoviePicker.Api.Infrastructure.DoesTheDogDie;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.DoesTheDogDie;

public sealed class StubTriggerWarningSourceTests
{
    [Fact]
    public async Task FindAsync_OtherStubFilm_CarriesAnimalDeathAndFlashingLights()
    {
        var warnings = await new StubTriggerWarningSource().FindAsync(999_002, MovieMediaType.Movie);

        Assert.Equal([TriggerWarning.AnimalDeath, TriggerWarning.FlashingLights], warnings);
    }

    [Fact]
    public async Task FindAsync_AnyOtherTitle_CarriesNothing()
    {
        Assert.Empty((await new StubTriggerWarningSource().FindAsync(999_001, MovieMediaType.Movie))!);
        Assert.Empty((await new StubTriggerWarningSource().FindAsync(999_002, MovieMediaType.Tv))!);
    }
}
