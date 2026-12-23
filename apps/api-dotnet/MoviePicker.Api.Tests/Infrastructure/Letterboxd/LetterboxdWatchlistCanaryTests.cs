using Microsoft.Extensions.Logging.Abstractions;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Letterboxd;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Letterboxd;

public sealed class CanaryFactAttribute : FactAttribute
{
    public const string UsernameVariable = "LETTERBOXD_CANARY_USERNAME";

    public CanaryFactAttribute()
    {
        if (string.IsNullOrWhiteSpace(Environment.GetEnvironmentVariable(UsernameVariable)))
            Skip = $"{UsernameVariable} not set: this test reads a live Letterboxd page.";
    }
}

[Trait("Category", "Canary")]
public sealed class LetterboxdWatchlistCanaryTests
{
    [CanaryFact]
    public async Task TheLiveWatchlistMarkup_IsStillReadByTheRealClient()
    {
        var username = Environment.GetEnvironmentVariable(CanaryFactAttribute.UsernameVariable)!;
        using var http = new HttpClient();
        LetterboxdWatchlistClient.ConfigureHttpClient(http);
        var sut = new LetterboxdWatchlistClient(http, NullLogger<LetterboxdWatchlistClient>.Instance);

        var snapshot = await sut.GetWatchlistAsync(username);

        Assert.True(snapshot.IsComplete, $"the watchlist of {username} could not be read completely");
        Assert.NotEmpty(snapshot.Films);
    }

    [CanaryFact]
    public async Task TheLiveWatchedFilmsMarkup_IsStillReadByTheRealClient()
    {
        var username = Environment.GetEnvironmentVariable(CanaryFactAttribute.UsernameVariable)!;
        using var http = new HttpClient();
        LetterboxdWatchlistClient.ConfigureHttpClient(http);
        var sut = new LetterboxdWatchlistClient(http, NullLogger<LetterboxdWatchlistClient>.Instance);

        var snapshot = await sut.GetWatchedFilmsAsync(username);

        Assert.True(snapshot.IsComplete, $"the watched films of {username} could not be read completely");
        Assert.NotEmpty(snapshot.Films);
        Assert.Contains(snapshot.Films, film => film.Rating is not null);
    }

    [CanaryFact]
    public async Task TheLiveFilmPageMarkup_StillGivesTheLetterboxdRating()
    {
        using var http = new HttpClient(new SocketsHttpHandler { AllowAutoRedirect = false });
        LetterboxdRatingClient.ConfigureHttpClient(http);
        var sut = new LetterboxdRatingClient(http, new RecordingSharedQuota(), NullLogger<LetterboxdRatingClient>.Instance);

        var lookup = await sut.FindAsync(new LetterboxdRatedFilm(27205, "Inception", "Inception", "2010"));

        var rating = lookup.Rating;
        Assert.NotNull(rating);
        Assert.True(rating.Average > 3 && rating.Count > 1000, $"unlikely rating of Inception: {rating}");
        Assert.Equal("https://letterboxd.com/film/inception/", rating.Url);
    }
}
