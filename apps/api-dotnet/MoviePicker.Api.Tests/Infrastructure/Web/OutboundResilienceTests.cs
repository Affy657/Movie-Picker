using System.Net;
using Microsoft.Extensions.Http.Resilience;
using MoviePicker.Api.Infrastructure.Web;
using Polly;
using Polly.Simmy;
using Polly.Simmy.Outcomes;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

public sealed class OutboundResilienceTests
{
    private const string TmdbDetailsUrl = "https://api.themoviedb.org/3/movie/27205";
    private const string ResendEmailsUrl = "https://api.resend.com/emails";

    private static readonly OutboundResilienceTiming Instant = new()
    {
        FirstRetryDelay = TimeSpan.Zero,
        LongestRetryDelay = TimeSpan.FromMilliseconds(1),
        BreakDuration = TimeSpan.FromSeconds(30),
        BreakerSamplingDuration = TimeSpan.FromSeconds(30),
    };

    private static readonly OutboundPolicy ReadPolicy = new(TimeSpan.FromSeconds(2));

    private sealed class ScriptedHandler(Func<int, HttpRequestMessage, CancellationToken, Task<HttpResponseMessage>> answer)
        : HttpMessageHandler
    {
        private int _calls;

        public int Calls => _calls;

        public List<string?> IdempotencyKeys { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            var call = Interlocked.Increment(ref _calls);
            IdempotencyKeys.Add(request.Headers.TryGetValues(OutboundResilience.IdempotencyKeyHeader, out var keys)
                ? keys.Single()
                : null);
            return answer(call, request, cancellationToken);
        }
    }

    private static Task<HttpResponseMessage> Status(HttpStatusCode status) =>
        Task.FromResult(new HttpResponseMessage(status));

    private static ScriptedHandler Answering(params HttpStatusCode[] statuses) =>
        new((call, _, _) => Status(statuses[Math.Min(call, statuses.Length) - 1]));

    private static HttpClient Resilient(HttpMessageHandler downstream, OutboundPolicy? policy = null)
    {
        var builder = new ResiliencePipelineBuilder<HttpResponseMessage>();
        OutboundResilience.Compose(builder, policy ?? ReadPolicy, Instant);
        HttpMessageHandler attempt = (policy ?? ReadPolicy).AttemptTimeout is { } timeout
            ? new RequestTimeoutHandler(timeout) { InnerHandler = downstream }
            : downstream;
        var chain = new OutboundFailureTranslationHandler
        {
            InnerHandler = new ResilienceHandler(builder.Build()) { InnerHandler = attempt },
        };
        return new HttpClient(chain);
    }

    private static HttpRequestMessage Post(string? idempotencyKey)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, ResendEmailsUrl) { Content = new StringContent("{}") };
        if (idempotencyKey is not null)
            request.Headers.Add(OutboundResilience.IdempotencyKeyHeader, idempotencyKey);
        return request;
    }

    [Fact]
    public async Task APassingFailureIsRetriedUntilTheServiceAnswers()
    {
        var downstream = Answering(HttpStatusCode.ServiceUnavailable, HttpStatusCode.BadGateway, HttpStatusCode.OK);
        using var http = Resilient(downstream);

        using var response = await http.GetAsync(TmdbDetailsUrl);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(3, downstream.Calls);
    }

    [Fact]
    public async Task ANetworkFailureIsRetried()
    {
        var downstream = new ScriptedHandler((call, _, _) => call == 1
            ? throw new HttpRequestException("connection reset")
            : Status(HttpStatusCode.OK));
        using var http = Resilient(downstream);

        using var response = await http.GetAsync(TmdbDetailsUrl);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(2, downstream.Calls);
    }

    [Fact]
    public async Task AFailureThatLastsIsReturnedAfterTwoRetries()
    {
        var downstream = Answering(HttpStatusCode.ServiceUnavailable);
        using var http = Resilient(downstream);

        using var response = await http.GetAsync(TmdbDetailsUrl);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal(1 + OutboundResilience.DefaultRetryAttempts, downstream.Calls);
    }

    [Theory]
    [InlineData(HttpStatusCode.NotFound)]
    [InlineData(HttpStatusCode.Unauthorized)]
    [InlineData(HttpStatusCode.Forbidden)]
    [InlineData(HttpStatusCode.BadRequest)]
    [InlineData(HttpStatusCode.TooManyRequests)]
    public async Task AnAnswerThatWouldNotChangeIsNeverReplayed(HttpStatusCode status)
    {
        var downstream = Answering(status, HttpStatusCode.OK);
        using var http = Resilient(downstream);

        using var response = await http.GetAsync(TmdbDetailsUrl);

        Assert.Equal(status, response.StatusCode);
        Assert.Equal(1, downstream.Calls);
    }

    [Fact]
    public async Task AServiceBilledPerCallIsNeverRetried()
    {
        var downstream = Answering(HttpStatusCode.ServiceUnavailable, HttpStatusCode.OK);
        using var http = Resilient(downstream, ReadPolicy with { MaxRetryAttempts = 0 });

        using var response = await http.GetAsync(TmdbDetailsUrl);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal(1, downstream.Calls);
        Assert.Equal(ReadPolicy.AttemptTimeout, (ReadPolicy with { MaxRetryAttempts = 0 }).TotalTimeout);
    }

    [Fact]
    public async Task TooManyRequestsIsRetriedWhenThePolicyAllowsIt()
    {
        var downstream = Answering(HttpStatusCode.TooManyRequests, HttpStatusCode.OK);
        using var http = Resilient(downstream, ReadPolicy with { RetriesTooManyRequests = true });

        using var response = await http.GetAsync(TmdbDetailsUrl);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(2, downstream.Calls);
    }

    [Fact]
    public async Task APostWithoutAnIdempotencyKeyIsNeverReplayed()
    {
        var downstream = Answering(HttpStatusCode.ServiceUnavailable, HttpStatusCode.Created);
        using var http = Resilient(downstream);

        using var response = await http.SendAsync(Post(idempotencyKey: null));

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Equal(1, downstream.Calls);
    }

    [Fact]
    public async Task APostThatTimesOutWithoutAnIdempotencyKeyIsNeverReplayed()
    {
        var downstream = new ScriptedHandler((_, _, _) => throw new HttpRequestException("connection reset"));
        using var http = Resilient(downstream);

        await Assert.ThrowsAsync<HttpRequestException>(() => http.SendAsync(Post(idempotencyKey: null)));

        Assert.Equal(1, downstream.Calls);
    }

    [Fact]
    public async Task APostWithAnIdempotencyKeyIsReplayedUnderTheSameKey()
    {
        var downstream = Answering(HttpStatusCode.ServiceUnavailable, HttpStatusCode.OK);
        using var http = Resilient(downstream);

        using var response = await http.SendAsync(Post("password-reset/42"));

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(["password-reset/42", "password-reset/42"], downstream.IdempotencyKeys);
    }

    [Fact]
    public async Task AConflictOnAnIdempotencyKeyIsAFinalAnswerLeftToTheSender()
    {
        var downstream = Answering(HttpStatusCode.Conflict, HttpStatusCode.OK);
        using var http = Resilient(downstream);

        using var response = await http.SendAsync(Post("password-reset/42"));

        Assert.Equal(HttpStatusCode.Conflict, response.StatusCode);
        Assert.Equal(1, downstream.Calls);
    }

    [Fact]
    public async Task APipelineTimedByAnInnerHandlerAddsNoDeadlineOfItsOwn()
    {
        var downstream = new ScriptedHandler(async (call, _, ct) =>
        {
            if (call == 1)
                await Task.Delay(TimeSpan.FromMilliseconds(300), ct);
            return new HttpResponseMessage(HttpStatusCode.OK);
        });
        using var http = Resilient(downstream, OutboundPolicy.TimedByAnInnerHandler());

        using var response = await http.GetAsync(TmdbDetailsUrl);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1, downstream.Calls);
    }

    [Fact]
    public async Task AnAttemptThatHangsIsAbandonedAndRetried()
    {
        var downstream = new ScriptedHandler(async (call, _, ct) =>
        {
            if (call == 1)
                await Task.Delay(Timeout.InfiniteTimeSpan, ct);
            return new HttpResponseMessage(HttpStatusCode.OK);
        });
        using var http = Resilient(downstream, new OutboundPolicy(TimeSpan.FromMilliseconds(100)));

        using var response = await http.GetAsync(TmdbDetailsUrl);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(2, downstream.Calls);
    }

    [Fact]
    public async Task AServiceThatNeverAnswersFailsAsANetworkErrorOnceTheTotalBudgetIsSpent()
    {
        var downstream = new ScriptedHandler(async (_, _, ct) =>
        {
            await Task.Delay(Timeout.InfiniteTimeSpan, ct);
            return new HttpResponseMessage(HttpStatusCode.OK);
        });
        using var http = Resilient(downstream, new OutboundPolicy(TimeSpan.FromMilliseconds(100)));

        var ex = await Assert.ThrowsAsync<HttpRequestException>(() => http.GetAsync(TmdbDetailsUrl));

        Assert.Equal(HttpStatusCode.GatewayTimeout, ex.StatusCode);
    }

    [Fact]
    public async Task ACallerThatGivesUpIsNotRetried()
    {
        using var abandon = new CancellationTokenSource();
        var downstream = new ScriptedHandler(async (_, _, ct) =>
        {
            await abandon.CancelAsync();
            ct.ThrowIfCancellationRequested();
            return new HttpResponseMessage(HttpStatusCode.OK);
        });
        using var http = Resilient(downstream);

        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => http.GetAsync(TmdbDetailsUrl, abandon.Token));

        Assert.Equal(1, downstream.Calls);
    }

    [Fact]
    public async Task AServiceDownOpensTheBreakerAndLaterCallsFailFastWithoutLeaving()
    {
        var downstream = Answering(HttpStatusCode.ServiceUnavailable);
        using var http = Resilient(downstream);
        var callsToOpenTheBreaker = (int)Math.Ceiling(
            OutboundResilience.BreakingMinimumThroughput / (double)(1 + OutboundResilience.DefaultRetryAttempts));

        for (var call = 0; call < callsToOpenTheBreaker; call++)
            await SucceedsAsync(http, TmdbDetailsUrl);
        var callsWhileClosed = downstream.Calls;

        var ex = await Assert.ThrowsAsync<HttpRequestException>(() => http.GetAsync(TmdbDetailsUrl));

        Assert.Equal(HttpStatusCode.ServiceUnavailable, ex.StatusCode);
        Assert.Equal(callsWhileClosed, downstream.Calls);
    }

    [Fact]
    public async Task NotFoundAnswersNeverOpenTheBreaker()
    {
        var downstream = Answering(HttpStatusCode.NotFound);
        using var http = Resilient(downstream);

        for (var call = 0; call < OutboundResilience.BreakingMinimumThroughput * 2; call++)
        {
            using var _ = await http.GetAsync(TmdbDetailsUrl);
        }

        Assert.Equal(OutboundResilience.BreakingMinimumThroughput * 2, downstream.Calls);
    }

    [Fact]
    public async Task WithTmdbFailingThirtyPercentOfTheTimeNearlyEveryLookupStillSucceeds()
    {
        const int Lookups = 300;
        const double FaultRate = 0.3;

        var resilientSuccesses = await CountSuccessesAsync(Resilient(ChaoticTmdb(FaultRate, seed: 2026)), Lookups);
        var bareSuccesses = await CountSuccessesAsync(new HttpClient(ChaoticTmdb(FaultRate, seed: 2026)), Lookups);

        Assert.InRange(bareSuccesses / (double)Lookups, 0.6, 0.8);
        Assert.True(
            resilientSuccesses / (double)Lookups >= 0.95,
            $"{resilientSuccesses} of {Lookups} lookups succeeded through the resilient client");
    }

    private static ScriptedHandler ChaoticTmdb(double faultRate, int seed)
    {
        var random = new Random(seed);
        var chaos = new ResiliencePipelineBuilder<HttpResponseMessage>()
            .AddChaosOutcome(new ChaosOutcomeStrategyOptions<HttpResponseMessage>
            {
                InjectionRate = faultRate,
                Randomizer = random.NextDouble,
                OutcomeGenerator = _ => ValueTask.FromResult<Outcome<HttpResponseMessage>?>(random.Next(2) == 0
                    ? Outcome.FromResult(new HttpResponseMessage(HttpStatusCode.ServiceUnavailable))
                    : Outcome.FromException<HttpResponseMessage>(new HttpRequestException("connection reset"))),
            })
            .Build();
        return new ScriptedHandler((_, _, ct) =>
            chaos.ExecuteAsync(static _ => ValueTask.FromResult(new HttpResponseMessage(HttpStatusCode.OK)), ct).AsTask());
    }

    private static async Task<int> CountSuccessesAsync(HttpClient http, int lookups)
    {
        using (http)
        {
            var successes = 0;
            for (var lookup = 0; lookup < lookups; lookup++)
            {
                if (await SucceedsAsync(http, $"{TmdbDetailsUrl}?lookup={lookup}"))
                    successes++;
            }
            return successes;
        }
    }

    private static async Task<bool> SucceedsAsync(HttpClient http, string url)
    {
        try
        {
            using var response = await http.GetAsync(url);
            return response.IsSuccessStatusCode;
        }
        catch (HttpRequestException)
        {
            return false;
        }
    }
}
