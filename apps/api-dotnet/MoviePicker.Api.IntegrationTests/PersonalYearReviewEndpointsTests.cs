using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class PersonalYearReviewEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string Route = "/api/v1/users/me/year-reviews/";
    private const string PastYear = "2025";
    private const string Companions = "companions";
    private const string Films = "films";
    private const string NightCount = "nightCount";
    private const string RuntimeMinutes = "runtimeMinutes";
    private const string UserId = "userId";

    private static readonly DateTimeOffset NightStart = new(2025, 3, 14, 19, 30, 0, TimeSpan.Zero);

    private static readonly string[] ReviewFields =
    [
        "year", "me", NightCount, "filmCount", RuntimeMinutes, Films, "best", "worst", "contrarian", Companions
    ];

    private readonly MoviePickerApplicationFactory _factory;

    public PersonalYearReviewEndpointsTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private sealed record Account(HttpClient Client, string Id);

    private async Task<Account> NewUserAsync(string displayName)
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, displayName);
        var me = await client.GetFromJsonAsync<JsonElement>("/api/v1/auth/me");
        return new Account(client, me.GetProperty(UserId).GetString()!);
    }

    private async Task SharedNightAsync(Account host, Account guest)
    {
        using var scope = _factory.Services.CreateScope();
        var services = scope.ServiceProvider;
        var events = services.GetRequiredService<IEventRepository>();
        var participants = services.GetRequiredService<IParticipantRepository>();
        var night = await events.AddAsync(new Event
        {
            Id = string.Empty,
            Title = "Ciné du jeudi",
            Date = "2025-03-14",
            Time = "20:30",
            Slug = "bilan-" + Guid.NewGuid().ToString("N")[..10],
            CreatorUserId = host.Id,
            CreatedAt = NightStart,
            UpdatedAt = NightStart
        });
        var hostSeat = await participants.AddAsync(new Participant { EventId = night.Id, Pseudo = "Hôte", UserId = host.Id, CreatedAt = NightStart, UpdatedAt = NightStart });
        var guestSeat = await participants.AddAsync(new Participant { EventId = night.Id, Pseudo = "Invitée", UserId = guest.Id, CreatedAt = NightStart, UpdatedAt = NightStart });
        var movie = await services.GetRequiredService<IMovieRepository>().InsertAsync(new Movie
        {
            EventId = night.Id,
            ParticipantId = guestSeat.Id,
            TmdbId = 666277,
            Title = "Past Lives",
            Year = "2023",
            CreatedAt = NightStart
        });
        var ratings = services.GetRequiredService<IMovieRatingRepository>();
        await ratings.UpsertAsync(new MovieRating { EventId = night.Id, MovieId = movie.Id, ParticipantId = hostSeat.Id, Value = 9, CreatedAt = NightStart, UpdatedAt = NightStart });
        await ratings.UpsertAsync(new MovieRating { EventId = night.Id, MovieId = movie.Id, ParticipantId = guestSeat.Id, Value = 6, CreatedAt = NightStart, UpdatedAt = NightStart });
        await events.UpdateAsync(night with
        {
            Winners = [new EventWinner { MovieId = movie.Id, Method = WinnerPickMethod.Wheel, PickedAt = NightStart, RuntimeMinutes = 106 }],
            ClosedAt = NightStart.AddHours(3)
        });
    }

    private static async Task<JsonElement> BodyOfAsync(HttpResponseMessage response) =>
        JsonElement.Parse(await response.Content.ReadAsStringAsync());

    private static string[] FieldsOf(JsonElement element) => [.. element.EnumerateObject().Select(property => property.Name)];

    [Fact]
    public async Task TheReview_WithoutASession_IsUnauthorized()
    {
        var response = await _factory.CreateClient().GetAsync(Route + PastYear);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task AYearThatIsNotOpen_IsNotFound()
    {
        var account = await NewUserAsync("BilanFutur");

        var response = await account.Client.GetAsync(Route + "2099");

        Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
        Assert.Equal(ErrorCodes.YearReviewNotFound, (await BodyOfAsync(response)).GetProperty("reason").GetString());
    }

    [Fact]
    public async Task TheAccount_ReadsItsNightsFilmsAndCompanionsOfTheYear()
    {
        var lea = await NewUserAsync("LéaBilan");
        var sam = await NewUserAsync("SamBilan");
        await SharedNightAsync(lea, sam);

        var response = await lea.Client.GetAsync(Route + PastYear);
        var review = await BodyOfAsync(response);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(ReviewFields, FieldsOf(review));
        Assert.Equal(2025, review.GetProperty("year").GetInt32());
        Assert.Equal(lea.Id, review.GetProperty("me").GetProperty(UserId).GetString());
        Assert.Equal("LéaBilan", review.GetProperty("me").GetProperty("displayName").GetString());
        Assert.Equal(1, review.GetProperty(NightCount).GetInt32());
        Assert.Equal(106, review.GetProperty(RuntimeMinutes).GetInt32());
        var film = review.GetProperty(Films)[0];
        Assert.Equal("Past Lives", film.GetProperty("title").GetString());
        Assert.Equal(7.5, film.GetProperty("averageRating").GetDouble());
        Assert.Equal("Invitée", film.GetProperty("proposerName").GetString());
        Assert.Equal(JsonValueKind.Null, review.GetProperty("best").ValueKind);
        Assert.Equal(JsonValueKind.Null, review.GetProperty("contrarian").ValueKind);
        var companion = Assert.Single(review.GetProperty(Companions).EnumerateArray());
        Assert.Equal([NightCount, UserId, "displayName", "avatarId"], FieldsOf(companion));
        Assert.Equal((sam.Id, 1), (companion.GetProperty(UserId).GetString(), companion.GetProperty(NightCount).GetInt32()));
    }

    [Fact]
    public async Task AnAccountWithoutNights_ReadsAnEmptyReview()
    {
        var account = await NewUserAsync("BilanVide");

        var review = await BodyOfAsync(await account.Client.GetAsync(Route + PastYear));

        Assert.Equal(ReviewFields, FieldsOf(review));
        Assert.Equal(0, review.GetProperty(NightCount).GetInt32());
        Assert.Equal(JsonValueKind.Null, review.GetProperty(RuntimeMinutes).ValueKind);
        Assert.Empty(review.GetProperty(Films).EnumerateArray());
        Assert.Empty(review.GetProperty(Companions).EnumerateArray());
    }

    [Fact]
    public async Task TheYears_WithoutASession_AreUnauthorized()
    {
        var response = await _factory.CreateClient().GetAsync(Route.TrimEnd('/'));

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task TheYears_ListTheYearsOfTheAccountNights_AndTheReviewStaysFrozen()
    {
        var lea = await NewUserAsync("LéaAnnées");
        var sam = await NewUserAsync("SamAnnées");
        var alone = await NewUserAsync("SeulAnnées");
        await SharedNightAsync(lea, sam);

        var years = await BodyOfAsync(await lea.Client.GetAsync(Route.TrimEnd('/')));
        var none = await BodyOfAsync(await alone.Client.GetAsync(Route.TrimEnd('/')));
        await lea.Client.GetAsync(Route + PastYear);
        await SharedNightAsync(lea, sam);
        var again = await BodyOfAsync(await lea.Client.GetAsync(Route + PastYear));

        Assert.Equal(["years"], FieldsOf(years));
        Assert.Equal([2025], years.GetProperty("years").EnumerateArray().Select(year => year.GetInt32()));
        Assert.Empty(none.GetProperty("years").EnumerateArray());
        Assert.Equal(1, again.GetProperty(NightCount).GetInt32());
    }
}
