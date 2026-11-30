using System.Net;
using System.Text.RegularExpressions;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.FriendGroups;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using Xunit;
using static MoviePicker.Api.Tests.UseCases.FriendGroups.FriendGroupTestKit;

namespace MoviePicker.Api.Tests.UseCases.FriendGroups;

public sealed class GetYearReviewDocumentHandlerTests : FriendGroupTestBase
{
    private const int Year = 2026;

    private const string Shell =
        "<!doctype html>\n<html lang=\"fr\">\n<head>\n<meta charset=\"UTF-8\" />\n"
        + "<meta property=\"og:title\" content=\"Titre du site\" />\n"
        + "<title>Titre du site</title>\n"
        + "</head>\n<body>\n<div id=\"root\"></div>\n</body>\n</html>\n";

    private readonly Mock<IWebShellSource> _shell = new();

    public GetYearReviewDocumentHandlerTests()
    {
        _shell.Setup(s => s.GetShellAsync(It.IsAny<CancellationToken>())).ReturnsAsync(Shell);
        Kit.Clock.Advance(new DateTimeOffset(2026, 12, 10, 12, 0, 0, TimeSpan.Zero) - Kit.Clock.Now);
    }

    private GetYearReviewDocumentHandler CreateSut() => new(
        Kit.Groups,
        Kit.YearReviewReader(),
        Kit.Posters.Object,
        _shell.Object,
        Options.Create(new MoviePickerOptions { PublicWebBaseUrl = "https://web.example/" }));

    private async Task WinAsync(string? groupId, string date, string title, string? poster, params int[] ratings)
    {
        var night = await Kit.Events.AddAsync(new Event
        {
            Title = "Soirée",
            Date = date,
            Time = "21:00",
            Slug = "night-" + date,
            CreatorUserId = Owner,
            GroupId = groupId,
            CreatedAt = Start,
            UpdatedAt = Start
        });
        var proposer = await Kit.Participants.AddAsync(new Participant { EventId = night.Id, Pseudo = "Léa", UserId = Owner });
        await Kit.Participants.AddAsync(new Participant { EventId = night.Id, Pseudo = "Sam", UserId = Member });
        var movie = await Kit.Movies.InsertAsync(new Movie
        {
            EventId = night.Id,
            ParticipantId = proposer.Id,
            TmdbId = title.Length,
            Title = title,
            Year = "2024",
            PosterPath = poster,
            CreatedAt = Start
        });
        for (var index = 0; index < ratings.Length; index++)
            await Kit.Ratings.UpsertAsync(new MovieRating { EventId = night.Id, MovieId = movie.Id, ParticipantId = $"rater-{index}", Value = ratings[index] });
        await Kit.Events.UpdateAsync(night with
        {
            Winners = [new EventWinner { MovieId = movie.Id, PickedAt = Start }],
            ClosedAt = Start
        });
    }

    private async Task<string> ShareAsync(string groupId) =>
        (await Kit.ShareYearReviewHandler().HandleAsync(Owner, groupId, Year)).Slug;

    private static string Meta(string html, string key)
    {
        var match = Regex.Match(html, $"<meta (?:property|name)=\"{Regex.Escape(key)}\" content=\"([^\"]*)\"");
        Assert.True(match.Success, $"missing meta {key}");
        return WebUtility.HtmlDecode(match.Groups[1].Value);
    }

    [Fact]
    public async Task HandleAsync_ASharedYear_DescribesItWithTheBestFilmsPoster()
    {
        var group = await SharedGroupAsync(Member);
        await WinAsync(group.Id, "2026-03-12", "Past Lives", "/past-lives.jpg", 9, 8);
        await WinAsync(group.Id, "2026-10-09", "Megalopolis", "/megalopolis.jpg", 3, 2);
        var slug = await ShareAsync(group.Id);

        var document = await CreateSut().HandleAsync(slug, "https://api.example/");

        Assert.Equal(200, document.StatusCode);
        Assert.Equal("Les cinéphiles, le bilan 2026", Meta(document.Html, "og:title"));
        Assert.Equal("2 soirées et 2 films vus ensemble en 2026. Meilleure note : Past Lives.", Meta(document.Html, "og:description"));
        Assert.Equal("https://api.example/past-lives.jpg", Meta(document.Html, "og:image"));
        Assert.Equal("Affiche de Past Lives", Meta(document.Html, "og:image:alt"));
        Assert.Equal($"https://web.example/b/{slug}", Meta(document.Html, "og:url"));
        Assert.Equal("noindex, nofollow", Meta(document.Html, "robots"));
        Assert.DoesNotContain(group.Id, document.Html, StringComparison.Ordinal);
    }

    [Fact]
    public async Task HandleAsync_AYearWithOneFilm_UsesTheSingularAndItsPoster()
    {
        var group = await SharedGroupAsync(Member);
        await WinAsync(group.Id, "2026-03-12", "Past Lives", "/past-lives.jpg");
        var slug = await ShareAsync(group.Id);

        var document = await CreateSut().HandleAsync(slug, "https://api.example");

        Assert.Equal("1 soirée et 1 film vu ensemble en 2026.", Meta(document.Html, "og:description"));
        Assert.Equal("https://api.example/past-lives.jpg", Meta(document.Html, "og:image"));
    }

    [Fact]
    public async Task HandleAsync_AnEmptyYear_FallsBackToTheSiteImage()
    {
        var group = await SharedGroupAsync(Member);
        var slug = await ShareAsync(group.Id);

        var document = await CreateSut().HandleAsync(slug, "https://api.example");

        Assert.Equal("Le bilan ciné 2026 du groupe sur Movie Picker.", Meta(document.Html, "og:description"));
        Assert.Equal("https://web.example/og-image.png", Meta(document.Html, "og:image"));
    }

    [Fact]
    public async Task HandleAsync_DescribesOnlyTheNightsOfTheGroup()
    {
        var group = await SharedGroupAsync(Member);
        await WinAsync(null, "2026-03-12", "Past Lives", "/past-lives.jpg", 9, 8);
        var slug = await ShareAsync(group.Id);

        var document = await CreateSut().HandleAsync(slug, "https://api.example");

        Assert.Equal("Le bilan ciné 2026 du groupe sur Movie Picker.", Meta(document.Html, "og:description"));
        Assert.DoesNotContain("Past Lives", document.Html, StringComparison.Ordinal);
    }

    [Fact]
    public async Task HandleAsync_AnUnknownOrStoppedLink_Answers404WithTheGenericPreview()
    {
        var group = await SharedGroupAsync(Member);
        var slug = await ShareAsync(group.Id);
        await Kit.StopSharingYearReviewHandler().HandleAsync(Owner, group.Id, Year);

        var document = await CreateSut().HandleAsync(slug, "https://api.example");

        Assert.Equal(404, document.StatusCode);
        Assert.Equal("Movie Picker", Meta(document.Html, "og:title"));
        Assert.DoesNotContain("Les cinéphiles", document.Html, StringComparison.Ordinal);
    }
}
