using System.Net.Http.Headers;
using System.Net.Http.Json;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.Builders;

namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal static class CatalogProbes
{
    private const string NotStored = "404";

    public static readonly AccessFamily Family = new(OpenAsync, new Dictionary<string, AccessProbe>(StringComparer.Ordinal)
    {
        ["GET /e/{slug}"] = new() { Arrange = ShareANightAsync },
        ["GET /r/{slug}"] = new() { Arrange = ShareARecapAsync },
        ["GET /api/v1/recaps/{recapSlug}"] = new() { Arrange = ShareARecapAsync },
        ["GET /b/{slug}"] = new() { Arrange = ShareAYearAsync },
        ["GET /api/v1/year-reviews/{slug}"] = new() { Arrange = ShareAYearAsync },
        ["GET /u/{slug}"] = new() { Arrange = ShareAProfileAsync },
        ["GET /u/{slug}/{section}"] = new() { Arrange = ShareAProfileAsync },
        ["GET /api/v1/movies/search"] = new() { Query = "?q=matrix" },
        ["GET /api/v1/people/search"] = new() { Query = "?q=nolan" },
        ["GET /api/v1/search"] = new() { Query = "?q=matrix" },
        ["GET /api/v1/banners/{key}"] = new() { Arrange = ProfilePhotos.UploadBannerAsync },
        ["GET /api/v1/posters/{posterKey}"] = new() { ReachedWhenAnswering = NotStored },
        ["GET /api/v1/posters/tmdb/{size}/{file}"] = new() { ReachedWhenAnswering = NotStored },
        ["POST /api/v1/usage-counts"] = new() { Body = (_, _) => new { metric = "event_link_opened", variant = "visitor.open" } },
        ["POST /api/v1/csp-reports"] = new()
        {
            Body = (_, _) => new StringContent("""{"csp-report":{"blocked-uri":"inline"}}""", new MediaTypeHeaderValue("application/csp-report"))
        }
    });

    private static async Task<AccessScene> OpenAsync(AccessWorld world)
    {
        var scene = new AccessScene(world);
        var owner = await world.ActorAsync(AccessActors.Owner);
        await ProfilePhotos.UploadAsync(scene, owner);
        scene["tmdbId"] = "603";
        scene["personId"] = "4242";
        scene["posterKey"] = new string('0', 64);
        scene["size"] = "w500";
        scene["file"] = "poster.jpg";
        scene["slug"] = "42-film-e2e-stub-42";
        return scene;
    }

    private static async Task ShareANightAsync(AccessScene scene) =>
        scene["slug"] = (await NightProbes.OpenAsync(scene.World))["slug"];

    private static async Task ShareARecapAsync(AccessScene scene)
    {
        var night = await NightProbes.OpenAsync(scene.World);
        await NightProbes.PickTheWinnerAsync(night);
        var detail = await AccessWorld.BodyOf(await scene.World.NewClient().GetAsync($"/api/v1/events/slug/{night["slug"]}"));
        scene["slug"] = scene["recapSlug"] = detail.GetProperty("recapSlug").GetString()!;
    }

    private static async Task ShareAYearAsync(AccessScene scene)
    {
        var group = await GroupProbes.OpenAsync(scene.World);
        scene.CleanUpAsync = group.CleanUpAsync;
        var creator = await scene.ActorAsync(AccessActors.Creator);
        var shared = await AccessWorld.BodyOf(await creator.Client.PostAsync($"/api/v1/groups/{group["id"]}/year-reviews/2025/share", null));
        scene["slug"] = shared.GetProperty("slug").GetString()!;
    }

    private static async Task ShareAProfileAsync(AccessScene scene)
    {
        var owner = await scene.ActorAsync(AccessActors.Owner);
        await AccessWorld.BodyOf(await owner.Client.PatchAsJsonAsync("/api/v1/auth/me", new { isProfilePublic = true, isWatchlistPublic = true }));
        scene["slug"] = owner.Handle;
        scene["section"] = "watchlist";
    }
}

internal static class ProfilePhotos
{
    public static async Task UploadAsync(AccessScene scene, AccessActor owner)
    {
        var profile = await AccessWorld.BodyOf(await owner.Client.PutAsJsonAsync("/api/v1/users/me/avatar-photo", Avatar()));
        scene["key"] = profile.GetProperty("avatarId").GetString()!.Split(':')[1];
    }

    public static async Task UploadBannerAsync(AccessScene scene)
    {
        var owner = await scene.ActorAsync(AccessActors.Owner);
        var profile = await AccessWorld.BodyOf(await owner.Client.PutAsJsonAsync("/api/v1/users/me/banner-photo", Banner()));
        scene["key"] = profile.GetProperty("bannerPhotoUrl").GetString()!.Split('/')[^1];
    }

    public static object Avatar() => new { contentType = "image/png", base64Content = Convert.ToBase64String(ImageHeaders.Png(256, 256)) };

    public static object Banner() => new { contentType = "image/jpeg", base64Content = Convert.ToBase64String(ImageHeaders.Jpeg(1600, 900)) };
}

internal static class SignInProbes
{
    private const string KnownEmail = "email";
    private const string NoSuchProvider = "404";

    public static readonly AccessFamily Family = new(OpenAsync, new Dictionary<string, AccessProbe>(StringComparer.Ordinal)
    {
        ["POST /api/v1/auth/register"] = new()
        {
            SpendsTheAccount = true,
            Body = (_, _) => new { email = $"u{Guid.NewGuid():N}@test.local", password = AccessWorld.Password, displayName = "Neuf" }
        },
        ["POST /api/v1/auth/login"] = new() { SpendsTheAccount = true, Body = (scene, _) => new { email = scene[KnownEmail], password = AccessWorld.Password } },
        ["POST /api/v1/auth/two-factor/verify"] = new() { Body = (_, _) => new { code = "000000" }, ReachedWhenAnswering = ErrorCodes.TwoFactorChallengeExpired },
        ["POST /api/v1/auth/guest/resume"] = new() { Body = (_, _) => new { token = "unknown" }, ReachedWhenAnswering = ErrorCodes.GuestLinkInvalid },
        ["GET /api/v1/auth/oauth/{provider}/start"] = new() { ReachedWhenAnswering = NoSuchProvider },
        ["GET /api/v1/auth/oauth/{provider}/callback"] = new() { ReachedWhenAnswering = NoSuchProvider },
        ["POST /api/v1/auth/email-verification/confirm"] = new() { Body = (_, _) => new { token = "unknown" }, ReachedWhenAnswering = ErrorCodes.InvalidEmailVerificationToken },
        ["POST /api/v1/auth/password-reset/request"] = new() { Body = (_, _) => new { email = "nobody@test.local" } },
        ["POST /api/v1/auth/password-reset/verify"] = new() { Body = (_, _) => new { token = "unknown" }, ReachedWhenAnswering = ErrorCodes.InvalidResetToken },
        ["POST /api/v1/auth/password-reset/confirm"] = new()
        {
            Body = (_, _) => new { token = "unknown", newPassword = AccessWorld.Password },
            ReachedWhenAnswering = ErrorCodes.InvalidResetToken
        },
        ["POST /api/v1/auth/passkeys/sign-in"] = new() { Body = Ceremony, ReachedWhenAnswering = ErrorCodes.PasskeyCeremonyExpired },
        ["POST /api/v1/auth/passkeys/sign-up"] = new() { Body = Ceremony, ReachedWhenAnswering = ErrorCodes.PasskeyCeremonyExpired },
        ["POST /api/v1/auth/passkeys/sign-up/options"] = new() { Body = (_, _) => new { email = $"u{Guid.NewGuid():N}@test.local", displayName = "Neuf" } }
    });

    private static object Ceremony(AccessScene scene, AccessActor actor) => new { token = "unknown", credential = "{}" };

    private static async Task<AccessScene> OpenAsync(AccessWorld world)
    {
        var scene = new AccessScene(world) { [KnownEmail] = (await world.ActorAsync(AccessActors.Owner)).Email };
        scene["provider"] = "unknown";
        return scene;
    }
}

internal static class AccountProbes
{
    private const string Me = "/api/v1/auth/me";
    private const string Mine = "/api/v1/users/me";
    private const string NoSuchProvider = "404";

    public static readonly AccessFamily Family = new(OpenAsync, new Dictionary<string, AccessProbe>(StringComparer.Ordinal)
    {
        ["POST /api/v1/auth/logout"] = new() { SpendsTheAccount = true },
        ["DELETE " + Me] = new() { SpendsTheAccount = true, Body = (_, _) => new { password = AccessWorld.Password } },
        ["PATCH " + Me] = new() { Body = (_, _) => new { bio = "Cinéphile" } },
        ["PATCH " + Me + "/password"] = new()
        {
            SpendsTheAccount = true,
            Body = (_, _) => new { currentPassword = AccessWorld.Password, newPassword = "efgh5678" }
        },
        ["POST " + Me + "/email-verification"] = new() { ReachedWhenAnswering = ErrorCodes.EmailConfirmationJustSent },
        ["POST " + Me + "/email-change"] = new()
        {
            SpendsTheAccount = true,
            Body = (_, _) => new { newEmail = $"u{Guid.NewGuid():N}@test.local", currentPassword = AccessWorld.Password }
        },
        ["POST " + Me + "/email-change/resend"] = new() { ReachedWhenAnswering = ErrorCodes.EmailChangeNotFound },
        ["DELETE " + Me + "/identities/{provider}"] = new() { ReachedWhenAnswering = NoSuchProvider },
        ["POST " + Me + "/passkeys"] = new() { Body = (_, _) => new { token = "unknown", credential = "{}" }, ReachedWhenAnswering = ErrorCodes.PasskeyCeremonyExpired },
        ["POST " + Me + "/two-factor"] = new()
        {
            Body = (_, _) => new { setupToken = "unknown", code = "000000", currentPassword = AccessWorld.Password },
            ReachedWhenAnswering = ErrorCodes.TwoFactorSetupExpired
        },
        ["DELETE " + Me + "/two-factor"] = new() { Body = (_, _) => new { code = "000000" }, ReachedWhenAnswering = ErrorCodes.TwoFactorNotEnabled },
        ["POST " + Me + "/two-factor/backup-codes"] = new() { Body = (_, _) => new { code = "000000" }, ReachedWhenAnswering = ErrorCodes.TwoFactorNotEnabled },
        ["DELETE " + Mine + "/sessions/others"] = new() { SpendsTheAccount = true },
        ["GET " + Mine + "/handle-availability"] = new() { Query = "?handle=cinephile" },
        ["POST " + Mine + "/event-templates"] = new() { SpendsTheAccount = true, Body = (_, _) => new { name = "Soirée horreur" } },
        ["POST " + Mine + "/favorites"] = new() { SpendsTheAccount = true, Body = (_, _) => Membership.Film(603) },
        ["POST " + Mine + "/popcorn-scores"] = new() { Body = (_, _) => new { score = 640, seconds = 45 } },
        ["PUT " + Mine + "/avatar-photo"] = new() { Body = (_, _) => ProfilePhotos.Avatar() },
        ["PUT " + Mine + "/avatar-frame"] = new() { Body = (_, _) => new { frame = "patron" }, ReachedWhenAnswering = ErrorCodes.AvatarFrameLocked },
        ["PUT " + Mine + "/banner"] = new() { Body = (_, _) => new { source = "film", tmdbId = 693134, imagePath = "/stub-backdrop-693134-1.jpg" } },
        ["PUT " + Mine + "/banner-photo"] = new() { Body = (_, _) => ProfilePhotos.Banner() },
        ["GET /api/v1/users/search"] = new() { Query = "?q=membre" },
        ["POST /api/v1/notifications/subscriptions"] = new() { Body = (_, _) => new { endpoint = "https://fcm.googleapis.com/fcm/send/abc", p256dh = "key", auth = "auth" } },
        ["DELETE /api/v1/notifications/subscriptions"] = new() { Body = (_, _) => new { endpoint = "https://fcm.googleapis.com/fcm/send/abc" } },
        ["PATCH /api/v1/notifications/preferences"] = new() { Body = (_, _) => new { preferences = new[] { new { type = "newfollower", enabled = false } } } },
        ["POST /api/v1/watchlist"] = new() { Body = (_, _) => Membership.Film(603) },
        ["DELETE /api/v1/watchlist/{tmdbId}"] = new() { ArrangeActor = (scene, actor) => KeepAsync(actor, "/api/v1/watchlist") },
        ["POST /api/v1/watched"] = new() { Body = (_, _) => Membership.Film(603) },
        ["PUT /api/v1/watched/{tmdbId}/rating"] = new() { ArrangeActor = (scene, actor) => KeepAsync(actor, "/api/v1/watched"), Body = (_, _) => new { value = 8 } },
        ["DELETE /api/v1/watched/{tmdbId}"] = new() { ArrangeActor = (scene, actor) => KeepAsync(actor, "/api/v1/watched") },
        ["POST /api/v1/saved-lists"] = new() { SpendsTheAccount = true, Body = (_, _) => new { sourceType = "tmdbCollection", sourceId = "1241" } },
        ["POST /api/v1/letterboxd/sync"] = new() { ReachedWhenAnswering = ErrorCodes.LetterboxdUsernameMissing },
        ["POST /api/v1/letterboxd/confirm"] = new() { Body = (_, _) => new { selections = new[] { Membership.Film(603) } }, ReachedWhenAnswering = ErrorCodes.LetterboxdUsernameMissing },
        ["POST /api/v1/letterboxd/export/read"] = new() { Body = (_, _) => new { files = new[] { new { name = "notes.txt", base64Content = "aGVsbG8=" } } }, ReachedWhenAnswering = ErrorCodes.LetterboxdExportUnreadable },
        ["POST /api/v1/letterboxd/export/import"] = new() { Body = (_, _) => new { target = "watchlist", rows = new[] { new { rowIndex = 1, title = "Film E2E Stub", year = "2024" } } } },
        ["POST " + Mine + "/letterboxd-import/sync"] = new() { ReachedWhenAnswering = ErrorCodes.LetterboxdUsernameMissing },
        ["POST " + Mine + "/letterboxd-import/export"] = new() { Body = (_, _) => new { watched = Array.Empty<object>() }, ReachedWhenAnswering = ErrorCodes.LetterboxdExportEmpty },
        ["POST /api/v1/idea-suggestions"] = new() { Body = (_, _) => new { category = "improvement", title = "Une idée simple", description = "Une description assez longue pour passer." } }
    });

    private static Task<AccessScene> OpenAsync(AccessWorld world) =>
        Task.FromResult(new AccessScene(world) { ["provider"] = "unknown", ["tmdbId"] = "603", ["year"] = "2025" });

    private static async Task KeepAsync(AccessActor actor, string root)
    {
        if (actor.Name is AccessActors.Member or AccessActors.Admin)
            await AccessWorld.BodyOf(await actor.Client.PostAsJsonAsync(root, Membership.Film(603)));
    }
}
