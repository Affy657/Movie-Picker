using System.Security.Claims;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Authentication.Cookies;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Application.UseCases.Auth.OAuth;
using MoviePicker.Api.Application.UseCases.Auth.PasswordReset;
using MoviePicker.Api.Application.UseCases.Auth.TwoFactor;
using MoviePicker.Api.Application.UseCases.UsageCounts;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Controllers;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Security;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class AuthControllerTests
{
    private const string WebBase = "https://www.example.test";

    private static readonly DateTimeOffset Now = new(2026, 9, 23, 20, 0, 0, TimeSpan.Zero);

    private static readonly TimeProvider Clock = new FixedClock(Now);

    private static readonly DataProtectionSecretSealer Sealer = new(new EphemeralDataProtectionProvider(), Clock);

    private sealed class FixedClock(DateTimeOffset now) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => now;
    }

    private static AuthController Controller(string? userId) =>
        new AuthController().WithContext(
            userId is null ? null : ControllerTestHelpers.AuthenticatedUser(userId));

    private static ICurrentUserAccessor Viewer(string? userId) =>
        Mock.Of<ICurrentUserAccessor>(accessor => accessor.GetUserId() == userId);

    private static AuthController SessionController(DateTimeOffset signedInAt, IAuthenticationService? authentication = null) =>
        new AuthController().WithContext(
            ControllerTestHelpers.AuthenticatedUser("u1", "Tester", RecentAuthentication.ClaimFor(signedInAt)),
            authentication);

    private static OAuthProviderCatalog GoogleEnabled() =>
        new(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["OAUTH_GOOGLE_CLIENT_ID"] = "client-id",
                ["OAUTH_GOOGLE_CLIENT_SECRET"] = "client-secret"
            })
            .Build());

    private static OAuthProviderCatalog GoogleAndGitHubEnabled() =>
        new(new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["OAUTH_GOOGLE_CLIENT_ID"] = "client-id",
                ["OAUTH_GOOGLE_CLIENT_SECRET"] = "client-secret",
                ["OAUTH_GITHUB_CLIENT_ID"] = "client-id",
                ["OAUTH_GITHUB_CLIENT_SECRET"] = "client-secret"
            })
            .Build());

    private static IOptions<MoviePickerOptions> Options() =>
        Microsoft.Extensions.Options.Options.Create(new MoviePickerOptions { PublicWebBaseUrl = WebBase });

    private static Mock<IAuthenticationService> ExternalSignIn(string? ticketProvider = OAuthProviders.Google, string? returnTo = null)
    {
        var authentication = new Mock<IAuthenticationService>();
        var external = new ClaimsPrincipal(new ClaimsIdentity(
            [new Claim(ClaimTypes.NameIdentifier, "external-subject")],
            AuthConstants.ExternalCookieScheme));
        var ticket = new AuthenticationProperties();
        if (ticketProvider is not null)
            ticket.Items[AuthController.ProviderItemKey] = ticketProvider;
        if (returnTo is not null)
            ticket.Items["returnTo"] = returnTo;
        authentication
            .Setup(a => a.AuthenticateAsync(It.IsAny<HttpContext>(), AuthConstants.ExternalCookieScheme))
            .ReturnsAsync(AuthenticateResult.Success(
                new AuthenticationTicket(external, ticket, AuthConstants.ExternalCookieScheme)));
        return authentication;
    }

    private static Mock<IOAuthLinkHandler> LinkHandler(OAuthOutcomeKind outcome)
    {
        var handler = new Mock<IOAuthLinkHandler>();
        handler
            .Setup(h => h.HandleAsync("u1", It.IsAny<ExternalLoginInfo>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new OAuthOutcome { Kind = outcome });
        return handler;
    }

    private static Task<IActionResult> Callback(AuthController controller, IOAuthLinkHandler linkHandler) =>
        controller.OAuthCallback(
            "google",
            new Mock<IOAuthLoginHandler>().Object,
            linkHandler,
            Mock.Of<IUsageRecorder>(),
            GoogleEnabled(),
            Options(),
            Sealer,
            Clock,
            NullLogger<AuthController>.Instance,
            ControllerTestHelpers.CurrentUserOf(controller),
            CancellationToken.None);

    [Fact]
    public async Task Register_SignsInAndReturnsCreatedAtMe()
    {
        var handler = new Mock<IRegisterUserHandler>();
        handler.Setup(h => h.HandleAsync(It.IsAny<RegisterRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegisterResponse { UserId = "u1", DisplayName = "Neo" });

        var result = await Controller(null).Register(new RegisterRequest(), handler.Object, Mock.Of<IUsageRecorder>(), Clock, CancellationToken.None);

        var created = Assert.IsType<CreatedAtActionResult>(result);
        Assert.Equal(nameof(AuthController.Me), created.ActionName);
    }

    [Fact]
    public async Task Login_SignsInAndReturnsOk()
    {
        var handler = new Mock<ILoginUserHandler>();
        handler.Setup(h => h.HandleAsync(It.IsAny<LoginRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new LoginResponse { UserId = "u1", DisplayName = "Neo" });

        var result = await Controller(null).Login(new LoginRequest(), handler.Object, Mock.Of<IUsageRecorder>(), Sealer, Clock, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
    }

    [Fact]
    public async Task Login_CarriesTheSignInTimeInTheSessionClaims()
    {
        var handler = new Mock<ILoginUserHandler>();
        handler.Setup(h => h.HandleAsync(It.IsAny<LoginRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new LoginResponse { UserId = "u1", DisplayName = "Neo" });
        var authentication = new Mock<IAuthenticationService>();
        ClaimsPrincipal? signedIn = null;
        authentication
            .Setup(a => a.SignInAsync(
                It.IsAny<HttpContext>(),
                CookieAuthenticationDefaults.AuthenticationScheme,
                It.IsAny<ClaimsPrincipal>(),
                It.IsAny<AuthenticationProperties?>()))
            .Callback<HttpContext, string?, ClaimsPrincipal, AuthenticationProperties?>((_, _, principal, _) => signedIn = principal)
            .Returns(Task.CompletedTask);
        var controller = new AuthController().WithContext(authentication: authentication.Object);

        await controller.Login(new LoginRequest(), handler.Object, Mock.Of<IUsageRecorder>(), Sealer, Clock, CancellationToken.None);

        Assert.NotNull(signedIn);
        Assert.True(RecentAuthentication.IsRecent(signedIn, Now + RecentAuthentication.Window));
        Assert.False(RecentAuthentication.IsRecent(signedIn, Now + RecentAuthentication.Window + TimeSpan.FromSeconds(1)));
    }

    [Fact]
    public async Task Login_AccountWithTwoFactor_SetsAChallengeInsteadOfASession()
    {
        var handler = new Mock<ILoginUserHandler>();
        handler.Setup(h => h.HandleAsync(It.IsAny<LoginRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new LoginResponse { UserId = "u1", DisplayName = "Neo", TwoFactorRequired = true });
        var authentication = new Mock<IAuthenticationService>();
        var usage = new Mock<IUsageRecorder>();
        var controller = new AuthController().WithContext(authentication: authentication.Object);

        var result = await controller.Login(
            new LoginRequest { ReturnTo = "/e/abc123" }, handler.Object, usage.Object, Sealer, Clock, CancellationToken.None);

        var body = Assert.IsType<LoginResponse>(Assert.IsType<OkObjectResult>(result).Value);
        Assert.True(body.TwoFactorRequired);
        Assert.Equal(string.Empty, body.UserId);
        authentication.Verify(
            a => a.SignInAsync(It.IsAny<HttpContext>(), It.IsAny<string?>(), It.IsAny<ClaimsPrincipal>(), It.IsAny<AuthenticationProperties?>()),
            Times.Never);
        usage.Verify(x => x.RecordAsync(It.IsAny<UsageCount>(), It.IsAny<CancellationToken>()), Times.Never);
        var challenge = ChallengeSetOn(controller);
        Assert.Equal(new TwoFactorChallenge(challenge.Id, "u1", UsageCount.FormMethod, "/e/abc123"), challenge);
    }

    private static TwoFactorChallenge ChallengeSetOn(ControllerBase controller)
    {
        var header = controller.HttpContext.Response.Headers.SetCookie.Single(value =>
            value!.StartsWith(AuthConstants.TwoFactorChallengeCookieName + "=", StringComparison.Ordinal))!;
        Assert.Contains("httponly", header, StringComparison.OrdinalIgnoreCase);
        Assert.Contains("path=" + TwoFactorChallengeCookie.Path, header, StringComparison.OrdinalIgnoreCase);
        var value = Uri.UnescapeDataString(header.Split(';')[0][(AuthConstants.TwoFactorChallengeCookieName.Length + 1)..]);
        return TwoFactorChallenge.TryOpen(Sealer, value)!;
    }

    private static void VerifyCounted(Mock<IUsageRecorder> usage, string metric, string variant) =>
        usage.Verify(
            x => x.RecordAsync(
                It.Is<UsageCount>(c => c.Metric == metric && c.Variant == variant),
                It.IsAny<CancellationToken>()),
            Times.Once);

    [Theory]
    [InlineData("/e/abc123", "email.event")]
    [InlineData("/l/token/rejoindre", "email.list")]
    [InlineData(null, "email.other")]
    public async Task Register_CountsTheSignUpWithWhereTheAccountWasHeading(string? returnTo, string variant)
    {
        var handler = new Mock<IRegisterUserHandler>();
        handler.Setup(h => h.HandleAsync(It.IsAny<RegisterRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new RegisterResponse { UserId = "u1", DisplayName = "Neo" });
        var usage = new Mock<IUsageRecorder>();

        await Controller(null).Register(
            new RegisterRequest { ReturnTo = returnTo }, handler.Object, usage.Object, Clock, CancellationToken.None);

        VerifyCounted(usage, UsageCount.UserSignedUpMetric, variant);
    }

    [Fact]
    public async Task Register_Refused_CountsNothing()
    {
        var handler = new Mock<IRegisterUserHandler>();
        handler.Setup(h => h.HandleAsync(It.IsAny<RegisterRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(Errors.EmailTaken());
        var usage = new Mock<IUsageRecorder>();

        await Assert.ThrowsAsync<ConflictException>(() => Controller(null).Register(
            new RegisterRequest { ReturnTo = "/e/abc123" }, handler.Object, usage.Object, Clock, CancellationToken.None));

        usage.Verify(x => x.RecordAsync(It.IsAny<UsageCount>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Login_CountsTheSignInWithWhereTheAccountWasHeading()
    {
        var handler = new Mock<ILoginUserHandler>();
        handler.Setup(h => h.HandleAsync(It.IsAny<LoginRequest>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new LoginResponse { UserId = "u1", DisplayName = "Neo" });
        var usage = new Mock<IUsageRecorder>();

        await Controller(null).Login(
            new LoginRequest { ReturnTo = "/r/recap1" }, handler.Object, usage.Object, Sealer, Clock, CancellationToken.None);

        VerifyCounted(usage, UsageCount.UserLoggedInMetric, "email.recap");
    }

    [Fact]
    public async Task Login_Refused_CountsNothing()
    {
        var handler = new Mock<ILoginUserHandler>();
        handler.Setup(h => h.HandleAsync(It.IsAny<LoginRequest>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(Errors.InvalidCredentials());
        var usage = new Mock<IUsageRecorder>();

        await Assert.ThrowsAsync<UnauthorizedException>(() => Controller(null).Login(
            new LoginRequest { ReturnTo = "/e/abc123" }, handler.Object, usage.Object, Sealer, Clock, CancellationToken.None));

        usage.Verify(x => x.RecordAsync(It.IsAny<UsageCount>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData(OAuthOutcomeKind.EmailNotVerified)]
    [InlineData(OAuthOutcomeKind.PasswordAccountRequiresManualLink)]
    [InlineData(OAuthOutcomeKind.UnlinkedIdentityRequiresManualLink)]
    [InlineData(OAuthOutcomeKind.IdentityLinkedToOtherAccount)]
    public async Task OAuthCallback_NoSignIn_CountsNothing(OAuthOutcomeKind outcome)
    {
        var loginHandler = new Mock<IOAuthLoginHandler>();
        loginHandler
            .Setup(h => h.HandleAsync(It.IsAny<ExternalLoginInfo>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new OAuthOutcome { Kind = outcome });
        var usage = new Mock<IUsageRecorder>();

        await new AuthController()
            .WithContext(authentication: ExternalSignIn(OAuthProviders.GitHub, "/e/abc123").Object)
            .OAuthCallback(
                OAuthProviders.GitHub,
                loginHandler.Object,
                new Mock<IOAuthLinkHandler>().Object,
                usage.Object,
                GoogleAndGitHubEnabled(),
                Options(),
                Sealer,
                Clock,
                NullLogger<AuthController>.Instance,
                Viewer(null),
                CancellationToken.None);

        usage.Verify(x => x.RecordAsync(It.IsAny<UsageCount>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Theory]
    [InlineData(true, "user_signed_up")]
    [InlineData(false, "user_logged_in")]
    public async Task OAuthCallback_SignIn_CountsTheProviderAndWhereTheAccountWasHeading(bool newAccount, string metric)
    {
        var loginHandler = new Mock<IOAuthLoginHandler>();
        loginHandler
            .Setup(h => h.HandleAsync(It.IsAny<ExternalLoginInfo>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new OAuthOutcome
            {
                Kind = OAuthOutcomeKind.SignedIn,
                User = new User { Id = "u9", DisplayName = "Neo" },
                IsNewAccount = newAccount
            });
        var usage = new Mock<IUsageRecorder>();

        await new AuthController()
            .WithContext(authentication: ExternalSignIn(OAuthProviders.GitHub, "/e/abc123").Object)
            .OAuthCallback(
                OAuthProviders.GitHub,
                loginHandler.Object,
                new Mock<IOAuthLinkHandler>().Object,
                usage.Object,
                GoogleAndGitHubEnabled(),
                Options(),
                Sealer,
                Clock,
                NullLogger<AuthController>.Instance,
                Viewer(null),
                CancellationToken.None);

        VerifyCounted(usage, metric, "github.event");
    }

    [Fact]
    public async Task OAuthCallback_AccountSuspendedWhenTheSessionIsWritten_GoesBackToTheLoginPage()
    {
        var loginHandler = new Mock<IOAuthLoginHandler>();
        loginHandler
            .Setup(h => h.HandleAsync(It.IsAny<ExternalLoginInfo>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new OAuthOutcome { Kind = OAuthOutcomeKind.SignedIn, User = new User { Id = "u9", DisplayName = "Neo" } });
        var authentication = ExternalSignIn(OAuthProviders.GitHub, "/e/abc123");
        authentication
            .Setup(a => a.SignInAsync(It.IsAny<HttpContext>(), CookieAuthenticationDefaults.AuthenticationScheme, It.IsAny<ClaimsPrincipal>(), It.IsAny<AuthenticationProperties?>()))
            .ThrowsAsync(Errors.AccountSuspended());
        var usage = new Mock<IUsageRecorder>();

        var result = await new AuthController()
            .WithContext(authentication: authentication.Object)
            .OAuthCallback(
                OAuthProviders.GitHub,
                loginHandler.Object,
                new Mock<IOAuthLinkHandler>().Object,
                usage.Object,
                GoogleAndGitHubEnabled(),
                Options(),
                Sealer,
                Clock,
                NullLogger<AuthController>.Instance,
                Viewer(null),
                CancellationToken.None);

        var redirect = Assert.IsType<RedirectResult>(result);
        Assert.Equal($"{WebBase}/login?oauthError=account_suspended&returnTo=%2Fe%2Fabc123", redirect.Url);
        usage.Verify(x => x.RecordAsync(It.IsAny<UsageCount>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task OAuthCallback_LinkToTheSignedInAccount_CountsNoSignIn()
    {
        var usage = new Mock<IUsageRecorder>();

        await SessionController(Now.AddMinutes(-2), ExternalSignIn().Object).OAuthCallback(
            "google",
            new Mock<IOAuthLoginHandler>().Object,
            LinkHandler(OAuthOutcomeKind.Linked).Object,
            usage.Object,
            GoogleEnabled(),
            Options(),
            Sealer,
            Clock,
            NullLogger<AuthController>.Instance,
            Viewer("u1"),
            CancellationToken.None);

        usage.Verify(x => x.RecordAsync(It.IsAny<UsageCount>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task Logout_ReturnsNoContent()
    {
        var handler = new Mock<ILogoutHandler>();

        var result = await Controller("u1").Logout(
            new LogoutRequest { PushEndpoint = "https://fcm.googleapis.com/fcm/send/abc" },
            "u1",
            handler.Object);

        Assert.IsType<NoContentResult>(result);
        handler.Verify(h => h.HandleAsync("u1", "https://fcm.googleapis.com/fcm/send/abc", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Logout_SignsOutFirstThenForgetsTheDeviceWithoutTheRequestToken()
    {
        var steps = new List<string>();
        var authentication = new Mock<IAuthenticationService>();
        authentication
            .Setup(a => a.SignOutAsync(It.IsAny<HttpContext>(), It.IsAny<string?>(), It.IsAny<AuthenticationProperties?>()))
            .Callback(() => steps.Add("sign-out"))
            .Returns(Task.CompletedTask);
        var handler = new Mock<ILogoutHandler>();
        CancellationToken cleanupToken = default;
        handler
            .Setup(h => h.HandleAsync(It.IsAny<string?>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .Callback<string?, string?, CancellationToken>((_, _, token) =>
            {
                steps.Add("forget-device");
                cleanupToken = token;
            })
            .Returns(Task.CompletedTask);
        var controller = new AuthController
        {
            ControllerContext = new ControllerContext
            {
                HttpContext = new DefaultHttpContext
                {
                    RequestServices = new ServiceCollection().AddSingleton(authentication.Object).BuildServiceProvider(),
                    User = ControllerTestHelpers.AuthenticatedUser("u1")
                }
            }
        };

        var result = await controller.Logout(
            new LogoutRequest { PushEndpoint = "https://fcm.googleapis.com/fcm/send/abc" },
            "u1",
            handler.Object);

        Assert.IsType<NoContentResult>(result);
        Assert.Equal(["sign-out", "forget-device"], steps);
        Assert.Equal(CancellationToken.None, cleanupToken);
    }

    [Fact]
    public void OAuthStart_Anonymous_ChallengesTheProvider()
    {
        var result = Controller(null).OAuthStart("google", "/settings/integrations", GoogleEnabled(), Options(), Clock);

        var challenge = Assert.IsType<ChallengeResult>(result);
        Assert.Equal(["google"], challenge.AuthenticationSchemes);
    }

    [Fact]
    public void OAuthStart_RecentSession_ChallengesTheProvider()
    {
        var result = SessionController(Now.AddMinutes(-2))
            .OAuthStart("google", "/settings/integrations", GoogleEnabled(), Options(), Clock);

        Assert.IsType<ChallengeResult>(result);
    }

    [Fact]
    public void OAuthStart_StaleSession_SendsBackToTheIntegrationsPage()
    {
        var result = SessionController(Now - RecentAuthentication.Window - TimeSpan.FromMinutes(1))
            .OAuthStart("google", "/settings/integrations", GoogleEnabled(), Options(), Clock);

        var redirect = Assert.IsType<RedirectResult>(result);
        Assert.Equal($"{WebBase}/settings/integrations?oauthError=reauthentication_required", redirect.Url);
    }

    [Fact]
    public void OAuthStart_SessionWithoutSignInTime_SendsBackToTheIntegrationsPage()
    {
        var result = Controller("u1").OAuthStart("google", "/settings/integrations", GoogleEnabled(), Options(), Clock);

        var redirect = Assert.IsType<RedirectResult>(result);
        Assert.Equal($"{WebBase}/settings/integrations?oauthError=reauthentication_required", redirect.Url);
    }

    [Theory]
    [InlineData(OAuthProviders.Google)]
    [InlineData(OAuthProviders.GitHub)]
    public void OAuthStart_RemembersTheProviderInTheTicket(string provider)
    {
        var result = Controller(null).OAuthStart(provider, "/settings/integrations", GoogleAndGitHubEnabled(), Options(), Clock);

        var challenge = Assert.IsType<ChallengeResult>(result);
        Assert.Equal(provider, challenge.Properties!.Items[AuthController.ProviderItemKey]);
    }

    [Theory]
    [InlineData(OAuthProviders.GitHub, OAuthProviders.Google)]
    [InlineData(OAuthProviders.Google, OAuthProviders.GitHub)]
    [InlineData(OAuthProviders.GitHub, null)]
    public async Task OAuthCallback_TicketOfAnotherProvider_IsRefusedBeforeAnyHandler(string routeProvider, string? ticketProvider)
    {
        var loginHandler = new Mock<IOAuthLoginHandler>();
        var linkHandler = new Mock<IOAuthLinkHandler>();
        var authentication = ExternalSignIn(ticketProvider);
        var anonymous = new AuthController().WithContext(authentication: authentication.Object);
        var signedIn = SessionController(Now.AddMinutes(-2), authentication.Object);

        foreach (var controller in new[] { anonymous, signedIn })
        {
            var result = await controller.OAuthCallback(
                routeProvider,
                loginHandler.Object,
                linkHandler.Object,
                Mock.Of<IUsageRecorder>(),
                GoogleAndGitHubEnabled(),
                Options(),
                Sealer,
                Clock,
                NullLogger<AuthController>.Instance,
                ControllerTestHelpers.CurrentUserOf(controller),
                CancellationToken.None);

            var redirect = Assert.IsType<RedirectResult>(result);
            Assert.Equal($"{WebBase}/login?oauthError=external_auth_failed", redirect.Url);
        }

        loginHandler.Verify(
            h => h.HandleAsync(It.IsAny<ExternalLoginInfo>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()),
            Times.Never);
        linkHandler.Verify(
            h => h.HandleAsync(It.IsAny<string>(), It.IsAny<ExternalLoginInfo>(), It.IsAny<CancellationToken>()),
            Times.Never);
    }

    [Fact]
    public async Task OAuthCallback_StaleSession_RefusesTheLink()
    {
        var linkHandler = LinkHandler(OAuthOutcomeKind.Linked);
        var controller = SessionController(Now - RecentAuthentication.Window - TimeSpan.FromMinutes(1), ExternalSignIn().Object);

        var result = await Callback(controller, linkHandler.Object);

        var redirect = Assert.IsType<RedirectResult>(result);
        Assert.Equal($"{WebBase}/settings/integrations?oauthError=reauthentication_required", redirect.Url);
        linkHandler.Verify(
            h => h.HandleAsync(It.IsAny<string>(), It.IsAny<ExternalLoginInfo>(), It.IsAny<CancellationToken>()),
            Times.Never);
    }

    [Theory]
    [InlineData(OAuthOutcomeKind.Linked, "oauthLinked=google")]
    [InlineData(OAuthOutcomeKind.ProviderAlreadyLinked, "oauthError=provider_already_linked")]
    [InlineData(OAuthOutcomeKind.IdentityLinkedToOtherAccount, "oauthError=identity_taken")]
    public async Task OAuthCallback_RecentSession_ReportsTheLinkOutcomeOnTheIntegrationsPage(OAuthOutcomeKind outcome, string expectedQuery)
    {
        var controller = SessionController(Now.AddMinutes(-2), ExternalSignIn().Object);

        var result = await Callback(controller, LinkHandler(outcome).Object);

        var redirect = Assert.IsType<RedirectResult>(result);
        Assert.Equal($"{WebBase}/settings/integrations?{expectedQuery}", redirect.Url);
    }

    private static AuthController GuestController(DateTimeOffset joinedAt, IAuthenticationService? authentication = null) =>
        new AuthController().WithContext(
            ControllerTestHelpers.AuthenticatedUser("guest-1", "Guest", RecentAuthentication.ClaimFor(joinedAt), GuestPrincipal.Claim()),
            authentication);

    [Fact]
    public void OAuthStart_GuestWhoJoinedLongAgo_ChallengesTheProviderLikeAVisitor()
    {
        var result = GuestController(Now - RecentAuthentication.Window - TimeSpan.FromMinutes(1))
            .OAuthStart("google", "/events/movie-night", GoogleEnabled(), Options(), Clock);

        Assert.IsType<ChallengeResult>(result);
    }

    [Fact]
    public async Task OAuthCallback_Guest_SignsInInsteadOfLinkingTheIdentityToTheGuest()
    {
        var linkHandler = new Mock<IOAuthLinkHandler>();
        var loginHandler = new Mock<IOAuthLoginHandler>();
        loginHandler
            .Setup(h => h.HandleAsync(It.IsAny<ExternalLoginInfo>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new OAuthOutcome { Kind = OAuthOutcomeKind.PasswordAccountRequiresManualLink });
        var controller = GuestController(Now.AddMinutes(-2), ExternalSignIn().Object);

        var result = await controller.OAuthCallback(
            "google",
            loginHandler.Object,
            linkHandler.Object,
            Mock.Of<IUsageRecorder>(),
            GoogleEnabled(),
            Options(),
            Sealer,
            Clock,
            NullLogger<AuthController>.Instance,
            ControllerTestHelpers.CurrentUserOf(controller),
            CancellationToken.None);

        var redirect = Assert.IsType<RedirectResult>(result);
        Assert.StartsWith($"{WebBase}/login?oauthError=account_exists", redirect.Url);
        linkHandler.VerifyNoOtherCalls();
    }

    private static Task<IActionResult> SignInCallback(IOAuthLoginHandler loginHandler) =>
        new AuthController().WithContext(authentication: ExternalSignIn().Object).OAuthCallback(
            "google",
            loginHandler,
            new Mock<IOAuthLinkHandler>().Object,
            Mock.Of<IUsageRecorder>(),
            GoogleEnabled(),
            Options(),
            Sealer,
            Clock,
            NullLogger<AuthController>.Instance,
            Viewer(null),
            CancellationToken.None);

    [Fact]
    public async Task OAuthCallback_BusinessErrorWhileSigningIn_SendsBackToTheLoginPageInsteadOfAnErrorBody()
    {
        var loginHandler = new Mock<IOAuthLoginHandler>();
        loginHandler
            .Setup(h => h.HandleAsync(It.IsAny<ExternalLoginInfo>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(Errors.OAuthLinkFailed());

        var result = await SignInCallback(loginHandler.Object);

        var redirect = Assert.IsType<RedirectResult>(result);
        Assert.Equal($"{WebBase}/login?oauthError=oauth_link_failed&returnTo=%2F", redirect.Url);
    }

    [Fact]
    public async Task OAuthCallback_BusinessErrorWhileLinking_SendsBackToTheIntegrationsPage()
    {
        var linkHandler = new Mock<IOAuthLinkHandler>();
        linkHandler
            .Setup(h => h.HandleAsync("u1", It.IsAny<ExternalLoginInfo>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(Errors.UserNotFound());
        var controller = SessionController(Now.AddMinutes(-2), ExternalSignIn().Object);

        var result = await Callback(controller, linkHandler.Object);

        var redirect = Assert.IsType<RedirectResult>(result);
        Assert.Equal($"{WebBase}/settings/integrations?oauthError=user_not_found", redirect.Url);
    }

    [Fact]
    public async Task OAuthCallback_IdentityTheUserUnlinked_SendsBackToTheLoginPageAskingForAManualLink()
    {
        var loginHandler = new Mock<IOAuthLoginHandler>();
        loginHandler
            .Setup(h => h.HandleAsync(It.IsAny<ExternalLoginInfo>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new OAuthOutcome { Kind = OAuthOutcomeKind.UnlinkedIdentityRequiresManualLink });

        var result = await SignInCallback(loginHandler.Object);

        var redirect = Assert.IsType<RedirectResult>(result);
        Assert.Equal($"{WebBase}/login?oauthError=identity_unlinked&returnTo=%2F", redirect.Url);
    }

    [Fact]
    public async Task OAuthCallback_AccountWithTwoFactor_AsksForTheCodeOnTheLoginPage()
    {
        var loginHandler = new Mock<IOAuthLoginHandler>();
        loginHandler
            .Setup(h => h.HandleAsync(It.IsAny<ExternalLoginInfo>(), It.IsAny<string?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(new OAuthOutcome
            {
                Kind = OAuthOutcomeKind.SignedIn,
                User = new User
                {
                    Id = "u1",
                    Email = "neo@example.test",
                    DisplayName = "Neo",
                    TwoFactor = new TwoFactorSettings
                    {
                        ProtectedSecret = "sealed",
                        EnabledAt = Now,
                        LastUsedStep = 0,
                        BackupCodeHashes = []
                    }
                }
            });
        var authentication = ExternalSignIn(returnTo: "/e/abc123");
        var controller = new AuthController().WithContext(authentication: authentication.Object);

        var result = await controller.OAuthCallback(
            "google",
            loginHandler.Object,
            new Mock<IOAuthLinkHandler>().Object,
            Mock.Of<IUsageRecorder>(),
            GoogleEnabled(),
            Options(),
            Sealer,
            Clock,
            NullLogger<AuthController>.Instance,
            ControllerTestHelpers.CurrentUserOf(controller),
            CancellationToken.None);

        var redirect = Assert.IsType<RedirectResult>(result);
        Assert.Equal($"{WebBase}/login?twoFactor=required&returnTo=%2Fe%2Fabc123", redirect.Url);
        authentication.Verify(
            a => a.SignInAsync(It.IsAny<HttpContext>(), CookieAuthenticationDefaults.AuthenticationScheme, It.IsAny<ClaimsPrincipal>(), It.IsAny<AuthenticationProperties?>()),
            Times.Never);
        var challenge = ChallengeSetOn(controller);
        Assert.Equal(new TwoFactorChallenge(challenge.Id, "u1", OAuthProviders.Google, "/e/abc123"), challenge);
    }

    [Fact]
    public async Task UnlinkIdentity_KeepsTheSessionTheRequestIsSignedInWith()
    {
        var handler = new Mock<IOAuthUnlinkHandler>();
        var controller = Controller("u1");
        AuthSessionKey.Remember(controller.HttpContext, "session-1");

        var result = await controller.UnlinkIdentity("github", handler.Object, Clock, "u1", CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        handler.Verify(h => h.HandleAsync("u1", "github", "session-1", It.IsAny<bool>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Theory]
    [InlineData(2, true)]
    [InlineData(11, false)]
    public async Task UnlinkIdentity_TellsTheHandlerWhetherTheSignInIsRecent(int minutesSinceSignIn, bool expectedRecent)
    {
        var handler = new Mock<IOAuthUnlinkHandler>();

        await SessionController(Now.AddMinutes(-minutesSinceSignIn))
            .UnlinkIdentity("github", handler.Object, Clock, "u1", CancellationToken.None);

        handler.Verify(
            h => h.HandleAsync("u1", "github", It.IsAny<string?>(), expectedRecent, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task Me_Authenticated_ReturnsOk()
    {
        var handler = new Mock<IGetUserProfileHandler>();

        var result = await Controller("u1").Me(handler.Object, "u1", CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync("u1", It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task PatchMe_NullBody_ReturnsBadRequest()
    {
        var result = await Controller("u1").PatchMe(null, new Mock<IPatchUserProfileHandler>().Object, "u1", CancellationToken.None);

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task PatchMe_Authenticated_ReturnsOk()
    {
        var handler = new Mock<IPatchUserProfileHandler>();

        var result = await Controller("u1").PatchMe(new PatchUserProfileRequest(), handler.Object, "u1", CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(
            h => h.HandleAsync("u1", It.IsAny<PatchUserProfileRequest>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ChangePassword_NullBody_ReturnsBadRequest()
    {
        var result = await Controller("u1").ChangePassword(null, new Mock<IChangePasswordHandler>().Object, Clock, "u1", CancellationToken.None);

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task ChangePassword_Authenticated_ReturnsNoContent()
    {
        var handler = new Mock<IChangePasswordHandler>();

        var result = await Controller("u1").ChangePassword(new ChangePasswordRequest(), handler.Object, Clock, "u1", CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        handler.Verify(
            h => h.HandleAsync("u1", It.IsAny<ChangePasswordRequest>(), It.IsAny<bool>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Theory]
    [InlineData(2, true)]
    [InlineData(11, false)]
    public async Task ChangePassword_TellsTheHandlerWhetherTheSignInIsRecent(int minutesSinceSignIn, bool expectedRecent)
    {
        var handler = new Mock<IChangePasswordHandler>();

        await SessionController(Now.AddMinutes(-minutesSinceSignIn))
            .ChangePassword(new ChangePasswordRequest(), handler.Object, Clock, "u1", CancellationToken.None);

        handler.Verify(
            h => h.HandleAsync("u1", It.IsAny<ChangePasswordRequest>(), expectedRecent, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ExportMyData_Authenticated_ReturnsJsonFile()
    {
        var handler = new Mock<IExportUserDataHandler>();
        handler.Setup(h => h.HandleAsync("u1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UserDataExportResponse { ExportedAt = DateTimeOffset.UtcNow });

        var result = await Controller("u1").ExportMyData(handler.Object, "u1", CancellationToken.None);

        var file = Assert.IsType<FileContentResult>(result);
        Assert.Equal("application/json", file.ContentType);
        Assert.NotEmpty(file.FileContents);
    }

    [Fact]
    public async Task ExportMyData_WritesItsEnumsWithTheNamesTheApiServes()
    {
        var handler = new Mock<IExportUserDataHandler>();
        handler.Setup(h => h.HandleAsync("u1", It.IsAny<CancellationToken>()))
            .ReturnsAsync(new UserDataExportResponse
            {
                ExportedAt = DateTimeOffset.UtcNow,
                Profile = new ExportedProfile
                {
                    UiTheme = UiThemePreference.Dark,
                    AccentColor = AccentColor.Purple,
                    RatingScale = RatingScale.Ten
                },
                SavedLists = [new ExportedSavedList { SourceType = ListSourceType.TmdbCollection, SourceId = "1241" }],
                WatchedTitles =
                [
                    new ExportedWatchedTitle { MediaType = MovieMediaType.Tv, Origin = WatchedOrigin.Letterboxd }
                ]
            });

        var result = await Controller("u1").ExportMyData(handler.Object, "u1", CancellationToken.None);

        using var json = System.Text.Json.JsonDocument.Parse(Assert.IsType<FileContentResult>(result).FileContents);
        var profile = json.RootElement.GetProperty("profile");
        Assert.Equal(
            ("dark", "purple", "ten"),
            (profile.GetProperty("uiTheme").GetString(), profile.GetProperty("accentColor").GetString(), profile.GetProperty("ratingScale").GetString()));
        Assert.Equal("tmdbCollection", json.RootElement.GetProperty("savedLists")[0].GetProperty("sourceType").GetString());
        var watched = json.RootElement.GetProperty("watchedTitles")[0];
        Assert.Equal(("tv", "letterboxd"), (watched.GetProperty("mediaType").GetString(), watched.GetProperty("origin").GetString()));
    }

    [Fact]
    public async Task DeleteMe_NullBody_ReturnsBadRequest()
    {
        var result = await Controller("u1").DeleteMe(null, new Mock<IDeleteAccountHandler>().Object, Clock, "u1", CancellationToken.None);

        Assert.IsType<BadRequestObjectResult>(result);
    }

    [Fact]
    public async Task DeleteMe_Authenticated_ReturnsNoContent()
    {
        var handler = new Mock<IDeleteAccountHandler>();

        var result = await Controller("u1").DeleteMe(new DeleteAccountRequest(), handler.Object, Clock, "u1", CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        handler.Verify(
            h => h.HandleAsync("u1", It.IsAny<DeleteAccountRequest>(), It.IsAny<bool>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Theory]
    [InlineData(2, true)]
    [InlineData(11, false)]
    public async Task DeleteMe_TellsTheHandlerWhetherTheSignInIsRecent(int minutesSinceSignIn, bool expectedRecent)
    {
        var handler = new Mock<IDeleteAccountHandler>();

        await SessionController(Now.AddMinutes(-minutesSinceSignIn))
            .DeleteMe(new DeleteAccountRequest(), handler.Object, Clock, "u1", CancellationToken.None);

        handler.Verify(
            h => h.HandleAsync("u1", It.IsAny<DeleteAccountRequest>(), expectedRecent, It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task RequestPasswordReset_ReturnsAccepted()
    {
        var handler = new Mock<IRequestPasswordResetHandler>();

        var result = await Controller(null).RequestPasswordReset(null!, handler.Object, CancellationToken.None);

        Assert.IsType<AcceptedResult>(result);
        handler.Verify(
            h => h.HandleAsync(It.IsAny<PasswordResetRequest>(), It.IsAny<CancellationToken>()),
            Times.Once);
    }

    [Fact]
    public async Task VerifyPasswordReset_ReturnsNoContent()
    {
        var handler = new Mock<IVerifyPasswordResetHandler>();

        var result = await Controller(null).VerifyPasswordReset(null!, handler.Object, CancellationToken.None);

        Assert.IsType<NoContentResult>(result);
        handler.Verify(h => h.HandleAsync(It.IsAny<PasswordResetVerifyRequest>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ConfirmPasswordReset_ReturnsOk()
    {
        var handler = new Mock<IConfirmPasswordResetHandler>();

        var result = await Controller(null).ConfirmPasswordReset(null!, handler.Object, CancellationToken.None);

        Assert.IsType<OkObjectResult>(result);
        handler.Verify(h => h.HandleAsync(It.IsAny<PasswordResetConfirmRequest>(), It.IsAny<CancellationToken>()), Times.Once);
    }
}
