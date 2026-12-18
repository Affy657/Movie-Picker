using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.IntegrationTests.Helpers;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class GroupYearReviewEndpointsTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const string Groups = "/api/v1/groups";
    private const string PastYear = "2025";
    private const string UnknownObjectId = "0123456789abcdef01234567";

    private static readonly string[] ReviewFields =
    [
        "year", "groupName", "members", "nightCount", "filmCount", "runtimeMinutes", "films",
        "best", "worst", "topProposers", "mostDivisive", "agreed", "regulars", "shareSlug"
    ];

    private readonly MoviePickerApplicationFactory _factory;

    public GroupYearReviewEndpointsTests(MoviePickerApplicationFactory factory) => _factory = factory;

    private sealed record Account(HttpClient Client, string Id, string Handle);

    private async Task<Account> NewUserAsync(string displayName)
    {
        var client = await IntegrationTestAuth.NewRegisteredClientAsync(_factory, displayName);
        var me = await client.GetFromJsonAsync<JsonElement>("/api/v1/auth/me");
        return new Account(client, me.GetProperty("userId").GetString()!, me.GetProperty("handle").GetString()!);
    }

    private async Task<(Account Owner, Account Member, string GroupId)> SharedGroupAsync(string tag)
    {
        var owner = await NewUserAsync($"Léa{tag}");
        var member = await NewUserAsync($"Sam{tag}");
        (await owner.Client.PostAsync($"/api/v1/users/{member.Handle}/follow", null)).EnsureSuccessStatusCode();
        var created = await owner.Client.PostAsJsonAsync(Groups, new { name = "Les cinéphiles" });
        var groupId = (await BodyOfAsync(created)).GetProperty("id").GetString()!;
        (await owner.Client.PostAsJsonAsync($"{Groups}/{groupId}/invitations", new { userId = member.Id })).EnsureSuccessStatusCode();
        (await member.Client.PostAsync($"{Groups}/{groupId}/invitation/accept", null)).EnsureSuccessStatusCode();
        return (owner, member, groupId);
    }

    private static async Task<JsonElement> BodyOfAsync(HttpResponseMessage response) =>
        JsonElement.Parse(await response.Content.ReadAsStringAsync());

    private static async Task<string?> ReasonOfAsync(HttpResponseMessage response) =>
        (await BodyOfAsync(response)).GetProperty("reason").GetString();

    private static string[] FieldsOf(JsonElement element) => [.. element.EnumerateObject().Select(property => property.Name)];

    [Theory]
    [InlineData("GET", "/" + UnknownObjectId + "/year-reviews")]
    [InlineData("GET", "/" + UnknownObjectId + "/year-reviews/" + PastYear)]
    [InlineData("POST", "/" + UnknownObjectId + "/year-reviews/" + PastYear + "/share")]
    [InlineData("DELETE", "/" + UnknownObjectId + "/year-reviews/" + PastYear + "/share")]
    public async Task TheMembersRoutes_WithoutASession_AreUnauthorized(string method, string suffix)
    {
        using var request = new HttpRequestMessage(new HttpMethod(method), Groups + suffix);

        var response = await _factory.CreateClient().SendAsync(request);

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task AMember_ReadsTheReview_SharesIt_AndAnyoneReadsItWithoutAccountIds()
    {
        var (owner, member, groupId) = await SharedGroupAsync("Review");
        var route = $"{Groups}/{groupId}/year-reviews/{PastYear}";

        var review = await BodyOfAsync(await member.Client.GetAsync(route));
        var shared = await owner.Client.PostAsync($"{route}/share", null);
        var slug = (await BodyOfAsync(shared)).GetProperty("slug").GetString()!;
        var again = await BodyOfAsync(await member.Client.PostAsync($"{route}/share", null));
        var visitor = await _factory.CreateClient().GetAsync($"/api/v1/year-reviews/{slug}");
        var publicReview = await BodyOfAsync(visitor);

        Assert.Equal(ReviewFields, FieldsOf(review));
        Assert.Equal(2025, review.GetProperty("year").GetInt32());
        Assert.Equal("Les cinéphiles", review.GetProperty("groupName").GetString());
        Assert.Equal(0, review.GetProperty("filmCount").GetInt32());
        Assert.Equal(JsonValueKind.Null, review.GetProperty("shareSlug").ValueKind);
        Assert.Equal([owner.Id, member.Id], review.GetProperty("members").EnumerateArray().Select(m => m.GetProperty("userId").GetString()));
        Assert.Equal(["userId", "displayName", "avatarId"], FieldsOf(review.GetProperty("members")[0]));
        Assert.Equal(HttpStatusCode.OK, shared.StatusCode);
        Assert.Equal(slug, again.GetProperty("slug").GetString());
        Assert.Equal(HttpStatusCode.OK, visitor.StatusCode);
        Assert.Equal("Les cinéphiles", publicReview.GetProperty("groupName").GetString());
        Assert.All(publicReview.GetProperty("members").EnumerateArray(), m => Assert.Equal(JsonValueKind.Null, m.GetProperty("userId").ValueKind));
        Assert.Equal(JsonValueKind.Null, publicReview.GetProperty("shareSlug").ValueKind);
        Assert.Equal(slug, (await BodyOfAsync(await member.Client.GetAsync(route))).GetProperty("shareSlug").GetString());
    }

    [Fact]
    public async Task TheYears_OfAGroupWithoutNights_AreEmpty_AndHiddenFromSomeoneOutside()
    {
        var (_, member, groupId) = await SharedGroupAsync("Years");
        var outsider = await NewUserAsync("IntrusYears");

        var years = await BodyOfAsync(await member.Client.GetAsync($"{Groups}/{groupId}/year-reviews"));
        var hidden = await outsider.Client.GetAsync($"{Groups}/{groupId}/year-reviews");

        Assert.Equal(["years"], FieldsOf(years));
        Assert.Empty(years.GetProperty("years").EnumerateArray());
        Assert.Equal(HttpStatusCode.NotFound, hidden.StatusCode);
    }

    [Fact]
    public async Task StoppingTheShare_TurnsThePublicLinkOff()
    {
        var (owner, member, groupId) = await SharedGroupAsync("Stop");
        var route = $"{Groups}/{groupId}/year-reviews/{PastYear}";
        var slug = (await BodyOfAsync(await owner.Client.PostAsync($"{route}/share", null))).GetProperty("slug").GetString()!;

        var stopped = await member.Client.DeleteAsync($"{route}/share");
        var visitor = await _factory.CreateClient().GetAsync($"/api/v1/year-reviews/{slug}");

        Assert.Equal(HttpStatusCode.NoContent, stopped.StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, visitor.StatusCode);
        Assert.Equal(ErrorCodes.YearReviewNotFound, await ReasonOfAsync(visitor));
    }

    [Fact]
    public async Task AYearThatIsNotOpen_IsNotFound()
    {
        var (owner, _, groupId) = await SharedGroupAsync("Future");
        var route = $"{Groups}/{groupId}/year-reviews/2099";

        HttpResponseMessage[] responses = [await owner.Client.GetAsync(route), await owner.Client.PostAsync($"{route}/share", null)];

        foreach (var response in responses)
        {
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
            Assert.Equal(ErrorCodes.YearReviewNotFound, await ReasonOfAsync(response));
        }
    }

    [Fact]
    public async Task TheReview_IsInvisibleToSomeoneOutsideTheGroup()
    {
        var (_, _, groupId) = await SharedGroupAsync("Hidden");
        var intruder = await NewUserAsync("IntrusBilan");
        var route = $"{Groups}/{groupId}/year-reviews/{PastYear}";

        HttpResponseMessage[] responses =
        [
            await intruder.Client.GetAsync(route),
            await intruder.Client.PostAsync($"{route}/share", null),
            await intruder.Client.DeleteAsync($"{route}/share")
        ];

        foreach (var response in responses)
        {
            Assert.Equal(HttpStatusCode.NotFound, response.StatusCode);
            Assert.Equal(ErrorCodes.GroupNotFound, await ReasonOfAsync(response));
        }
    }

    [Fact]
    public async Task TheSharePage_ServesTheShellWithThePreview_AndAnUnknownLinkAnswers404()
    {
        _factory.FakeWebShell.Next = FakeWebShellSource.Shell;
        var (owner, _, groupId) = await SharedGroupAsync("Document");
        var slug = (await BodyOfAsync(await owner.Client.PostAsync($"{Groups}/{groupId}/year-reviews/{PastYear}/share", null)))
            .GetProperty("slug").GetString()!;

        var page = await _factory.CreateClient().GetAsync($"/b/{slug}");
        var unknown = await _factory.CreateClient().GetAsync("/b/inconnu");

        Assert.Equal(HttpStatusCode.OK, page.StatusCode);
        Assert.Equal("text/html", page.Content.Headers.ContentType?.MediaType);
        var html = await page.Content.ReadAsStringAsync();
        Assert.Contains("<meta property=\"og:title\" content=\"Les cinéphiles, le bilan 2025\" />", html);
        Assert.Contains($"<meta property=\"og:url\" content=\"https://web.integration.test/b/{slug}\" />", html);
        Assert.DoesNotContain(groupId, html, StringComparison.Ordinal);
        Assert.Equal(HttpStatusCode.NotFound, unknown.StatusCode);
    }
}
