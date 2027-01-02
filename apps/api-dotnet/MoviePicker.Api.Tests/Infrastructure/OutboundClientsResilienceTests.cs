using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Http.Resilience;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Infrastructure;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Infrastructure.Posters;
using MoviePicker.Api.Infrastructure.Push;
using MoviePicker.Api.Infrastructure.Security;
using MoviePicker.Api.Infrastructure.Tmdb;
using MoviePicker.Api.Infrastructure.Web;
using Polly;
using Polly.Telemetry;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure;

public sealed class OutboundClientsResilienceTests
{
    private sealed class FakeEnv : IHostEnvironment
    {
        public string EnvironmentName { get; set; } = Environments.Development;
        public string ApplicationName { get; set; } = "Tests";
        public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
        public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
    }

    private sealed class ScriptedHandler(params Func<HttpResponseMessage>[] answers) : HttpMessageHandler
    {
        public List<HttpRequestMessage> Requests { get; } = [];

        public List<string?> IdempotencyKeys { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Requests.Add(request);
            IdempotencyKeys.Add(request.Headers.TryGetValues(OutboundResilience.IdempotencyKeyHeader, out var keys)
                ? keys.Single()
                : null);
            return Task.FromResult(answers[Math.Min(Requests.Count, answers.Length) - 1]());
        }
    }

    private static readonly OutboundResilienceTiming Instant = new()
    {
        FirstRetryDelay = TimeSpan.Zero,
        LongestRetryDelay = TimeSpan.FromMilliseconds(1),
    };

    private static ServiceCollection Wire(Dictionary<string, string?>? extra = null)
    {
        var config = new Dictionary<string, string?>
        {
            ["MONGODB_URI"] = "mongodb://localhost:27017/moviepicker_unit",
            ["EMAIL_PROVIDER"] = "resend",
            ["RESEND_API_KEY"] = "re_test_key",
            ["TMDB_API_KEY"] = "tmdb-test-key",
            ["LETTERBOXD_IMPORT_QUEUE"] = "projects/p/locations/l/queues/q",
            ["SCHEDULER_OIDC_AUDIENCE"] = "https://api.example.test",
            ["SCHEDULER_OIDC_SERVICE_ACCOUNT"] = "tasks@example.test",
        };
        foreach (var (key, value) in extra ?? [])
            config[key] = value;
        var configuration = new ConfigurationBuilder().AddInMemoryCollection(config).Build();
        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(configuration);
        services.AddMoviePicker(configuration, new FakeEnv());
        services.AddSingleton(Instant);
        services.AddSingleton<ISharedCache, InMemorySharedCache>();
        return services;
    }

    private static List<Type> HandlerChainOf(string clientName)
    {
        using var provider = Wire().BuildServiceProvider();
        var chain = new List<Type>();
        HttpMessageHandler? handler = provider.GetRequiredService<IHttpMessageHandlerFactory>().CreateHandler(clientName);
        while (handler is DelegatingHandler delegating)
        {
            chain.Add(delegating.GetType());
            handler = delegating.InnerHandler;
        }
        return chain;
    }

    public static TheoryData<string> OutboundClients() =>
    [
        nameof(TmdbMovieSearch),
        PosterFetchHttp.ClientName,
        nameof(ILetterboxdWatchlistClient),
        nameof(ILetterboxdImportDispatcher),
        nameof(ILetterboxdRatingSource),
        nameof(ILetterboxdTopSource),
        nameof(ITriggerWarningSource),
        nameof(IStreamingLinkSource),
        nameof(IEmailSender),
        WebPushSender.HttpClientName,
        nameof(IServiceObjectiveSource),
        CloudKmsMasterKeyDecrypter.HttpClientName,
    ];

    [Theory]
    [MemberData(nameof(OutboundClients))]
    public void EveryClientOfAThirdPartyServiceGoesThroughTheResiliencePipeline(string clientName)
    {
        var chain = HandlerChainOf(clientName);

        var translation = chain.IndexOf(typeof(OutboundFailureTranslationHandler));
        Assert.True(translation >= 0, $"{clientName} has no {nameof(OutboundFailureTranslationHandler)}");
        Assert.Equal(typeof(ResilienceHandler), chain.ElementAtOrDefault(translation + 1));
    }

    [Theory]
    [InlineData("OnTimeout", ResilienceEventSeverity.Warning)]
    [InlineData("OnCircuitOpened", ResilienceEventSeverity.Error)]
    public void ASlowServiceIsAWarningWhereasAnOpenBreakerStaysAnError(string eventName, ResilienceEventSeverity expected)
    {
        using var provider = Wire().BuildServiceProvider();
        var severityOf = provider.GetRequiredService<IOptions<TelemetryOptions>>().Value.SeverityProvider;
        var context = ResilienceContextPool.Shared.Get(CancellationToken.None);

        var severity = severityOf!(new SeverityProviderArguments(
            new ResilienceTelemetrySource("outbound", null, "strategy"),
            new ResilienceEvent(ResilienceEventSeverity.Error, eventName),
            context));

        Assert.Equal(expected, severity);
    }

    [Fact]
    public void TheStatusPageProbeMeasuresOutagesInsteadOfHidingThem()
    {
        Assert.DoesNotContain(typeof(ResilienceHandler), HandlerChainOf(HttpServiceEndpointProbe.HttpClientName));
    }

    [Fact]
    public void TmdbRetriesQueueForTheirOwnTokenAndAnOpenBreakerRefusesBeforeTheQueue()
    {
        var chain = HandlerChainOf(nameof(TmdbMovieSearch));

        Assert.True(chain.IndexOf(typeof(ResilienceHandler)) < chain.IndexOf(typeof(TmdbThrottleHandler)));
        Assert.True(chain.IndexOf(typeof(TmdbThrottleHandler)) < chain.IndexOf(typeof(RequestTimeoutHandler)));
    }

    [Theory]
    [InlineData(3, 3)]
    [InlineData(0, 1)]
    [InlineData(30, 10)]
    public void ATmdbAttemptIsTimedAfterItLeavesTheQueueAndThreeOfThemStayUnderHalfAMinute(int configured, int expected)
    {
        var attempt = OutboundClientsServiceCollectionExtensions.TmdbAttemptTimeout(
            new MoviePickerOptions { TmdbHttpTimeoutSeconds = configured });

        Assert.Equal(TimeSpan.FromSeconds(expected), attempt);
        Assert.Null(OutboundPolicy.TimedByAnInnerHandler().TotalTimeout);
        Assert.Equal(Timeout.InfiniteTimeSpan, OutboundPolicy.TimedByAnInnerHandler().ClientTimeout);
    }

    [Fact]
    public void ATmdbCallQueuedBehindTheBudgetHasNoDeadlineOfItsOwn()
    {
        using var provider = Wire().BuildServiceProvider();

        var client = provider.GetRequiredService<IHttpClientFactory>().CreateClient(nameof(TmdbMovieSearch));

        Assert.Equal(Timeout.InfiniteTimeSpan, client.Timeout);
    }

    private sealed class SilentService : HttpMessageHandler
    {
        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
            return new HttpResponseMessage(HttpStatusCode.OK);
        }
    }

    private sealed class StalledBody : Stream
    {
        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => 0; set => throw new NotSupportedException(); }
        public override void Flush() { }
        public override int Read(byte[] buffer, int offset, int count) => throw new NotSupportedException();
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancellationToken = default)
        {
            await Task.Delay(Timeout.InfiniteTimeSpan, cancellationToken);
            return 0;
        }
    }

    [Fact]
    public async Task ABodyThatStallsAfterItsHeadersCountsAgainstTheAttemptAndIsRetried()
    {
        var stalling = new ScriptedHandler(() => new HttpResponseMessage(HttpStatusCode.OK) { Content = new StreamContent(new StalledBody()) });
        var services = new ServiceCollection();
        services.AddSingleton(Instant);
        services.AddHttpClient("stalling")
            .AddOutboundResilience(new OutboundPolicy(TimeSpan.FromMilliseconds(200)))
            .ConfigurePrimaryHttpMessageHandler(() => stalling);
        await using var provider = services.BuildServiceProvider();
        using var client = provider.GetRequiredService<IHttpClientFactory>().CreateClient("stalling");

        var ex = await Assert.ThrowsAsync<HttpRequestException>(() => client.GetStringAsync("https://letterboxd.example.test/"));

        Assert.Equal(HttpStatusCode.GatewayTimeout, ex.StatusCode);
        Assert.Equal(1 + OutboundResilience.DefaultRetryAttempts, stalling.Requests.Count);
    }

    [Fact]
    public async Task APosterIsHandedOverAtItsHeadersSoTheFetcherCanRefuseAnOversizedBodyUnread()
    {
        var stalling = new ScriptedHandler(() => new HttpResponseMessage(HttpStatusCode.OK) { Content = new StreamContent(new StalledBody()) });
        var services = Wire();
        services.AddHttpClient(PosterFetchHttp.ClientName).ConfigurePrimaryHttpMessageHandler(() => stalling);
        await using var provider = services.BuildServiceProvider();
        using var client = provider.GetRequiredService<IHttpClientFactory>().CreateClient(PosterFetchHttp.ClientName);

        using var response = await client.GetAsync("https://image.tmdb.org/t/p/w500/poster.jpg", HttpCompletionOption.ResponseHeadersRead);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Theory]
    [InlineData("https://wns2-par02p.notify.windows.com/w/?token=a", "https://db5p.notify.windows.com/w/?token=b")]
    [InlineData("https://fcm.googleapis.com/fcm/send/a", "https://fcm.googleapis.com/fcm/send/b")]
    public void PushEndpointsOfOneServiceShareOneBreakerWhateverTheirHost(string first, string second)
    {
        Assert.Equal(
            WebPushSender.PushServiceOf(new HttpRequestMessage(HttpMethod.Post, first)),
            WebPushSender.PushServiceOf(new HttpRequestMessage(HttpMethod.Post, second)));
    }

    [Fact]
    public void EachPushServiceHasItsOwnBreaker()
    {
        Assert.NotEqual(
            WebPushSender.PushServiceOf(new HttpRequestMessage(HttpMethod.Post, "https://web.push.apple.com/a")),
            WebPushSender.PushServiceOf(new HttpRequestMessage(HttpMethod.Post, "https://fcm.googleapis.com/fcm/send/b")));
    }

    [Fact]
    public async Task AServiceThatNeverAnswersFailsAsAGatewayTimeoutTheAdaptersAlreadyHandle()
    {
        var services = new ServiceCollection();
        services.AddSingleton(Instant);
        services.AddHttpClient("silent")
            .AddOutboundResilience(new OutboundPolicy(TimeSpan.FromMilliseconds(1200)))
            .ConfigurePrimaryHttpMessageHandler(() => new SilentService());
        await using var provider = services.BuildServiceProvider();
        using var client = provider.GetRequiredService<IHttpClientFactory>().CreateClient("silent");

        var ex = await Assert.ThrowsAsync<HttpRequestException>(() => client.GetAsync("https://api.example.test/"));

        Assert.Equal(HttpStatusCode.GatewayTimeout, ex.StatusCode);
    }

    [Fact]
    public async Task AMovieDetailsLookupSurvivesATmdbHiccupAndSignsEachAttemptOnce()
    {
        var tmdb = new ScriptedHandler(
            () => new HttpResponseMessage(HttpStatusCode.BadGateway),
            () => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = JsonContent.Create(new { id = 27205, title = "Inception" }),
            });
        var services = Wire();
        services.AddHttpClient(nameof(TmdbMovieSearch)).ConfigurePrimaryHttpMessageHandler(() => tmdb);
        await using var provider = services.BuildServiceProvider();

        var details = await provider.GetRequiredService<ITmdbMovieSearch>()
            .GetDetailsAsync(27205, MovieMediaType.Movie, CatalogLanguage.French);

        Assert.Equal("Inception", details?.Title);
        Assert.Equal(2, tmdb.Requests.Count);
        Assert.All(tmdb.Requests, request =>
            Assert.Single(request.RequestUri!.Query.Split('&'), part => part.Contains("api_key=", StringComparison.Ordinal)));
    }

    [Theory]
    [InlineData(HttpStatusCode.ServiceUnavailable)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    public async Task AnEmailIsResentUnderTheSameIdempotencyKeySoResendDeliversItOnce(HttpStatusCode firstAnswer)
    {
        var resend = new ScriptedHandler(
            () => new HttpResponseMessage(firstAnswer),
            () => new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(new { id = "re_msg_1" }) });
        var services = Wire();
        services.AddHttpClient(nameof(IEmailSender)).ConfigurePrimaryHttpMessageHandler(() => resend);
        await using var provider = services.BuildServiceProvider();

        await provider.GetRequiredService<IEmailSender>()
            .SendAsync(new EmailMessage("alice@example.com", "Subject", "<p>html</p>", "text", "password-reset"));

        Assert.Equal(2, resend.IdempotencyKeys.Count);
        Assert.False(string.IsNullOrWhiteSpace(resend.IdempotencyKeys[0]));
        Assert.Equal(resend.IdempotencyKeys[0], resend.IdempotencyKeys[1]);
    }

    [Fact]
    public async Task TwoEmailsNeverShareAnIdempotencyKey()
    {
        var resend = new ScriptedHandler(
            () => new HttpResponseMessage(HttpStatusCode.OK) { Content = JsonContent.Create(new { id = "re_msg_1" }) });
        var services = Wire();
        services.AddHttpClient(nameof(IEmailSender)).ConfigurePrimaryHttpMessageHandler(() => resend);
        await using var provider = services.BuildServiceProvider();
        var sender = provider.GetRequiredService<IEmailSender>();
        var message = new EmailMessage("alice@example.com", "Subject", "<p>html</p>", "text", "password-reset");

        await sender.SendAsync(message);
        await sender.SendAsync(message);

        Assert.Equal(2, resend.IdempotencyKeys.Distinct().Count());
    }
}
