using System.Net;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Http.Resilience;
using Polly;
using Polly.CircuitBreaker;
using Polly.Retry;
using Polly.Telemetry;
using Polly.Timeout;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed record OutboundPolicy(
    TimeSpan? AttemptTimeout,
    int MaxRetryAttempts = OutboundResilience.DefaultRetryAttempts,
    bool RetriesTooManyRequests = false,
    bool AttemptReadsTheWholeBody = true)
{
    public static readonly TimeSpan RetryAllowance = TimeSpan.FromSeconds(1);

    public static readonly TimeSpan ClientTimeoutMargin = TimeSpan.FromSeconds(1);

    public static OutboundPolicy TimedByAnInnerHandler() => new(AttemptTimeout: null);

    public TimeSpan? TotalTimeout
    {
        get
        {
            if (AttemptTimeout is not { } attempt)
                return null;
            return MaxRetryAttempts == 0 ? attempt : attempt * 2 + RetryAllowance;
        }
    }

    public TimeSpan ClientTimeout => TotalTimeout is { } total ? total + ClientTimeoutMargin : Timeout.InfiniteTimeSpan;
}

public sealed class OutboundResilienceTiming
{
    public static readonly OutboundResilienceTiming Default = new();

    public TimeSpan FirstRetryDelay { get; init; } = TimeSpan.FromMilliseconds(200);

    public TimeSpan LongestRetryDelay { get; init; } = TimeSpan.FromSeconds(3);

    public TimeSpan BreakDuration { get; init; } = TimeSpan.FromSeconds(15);

    public TimeSpan BreakerSamplingDuration { get; init; } = TimeSpan.FromSeconds(30);
}

public static class OutboundResilience
{
    public const string PipelineName = "outbound";
    public const string IdempotencyKeyHeader = "Idempotency-Key";
    public const int DefaultRetryAttempts = 2;
    public const double BreakingFailureRatio = 0.5;
    public const int BreakingMinimumThroughput = 10;

    private static readonly HashSet<HttpMethod> ReplayableMethods = [HttpMethod.Get, HttpMethod.Head, HttpMethod.Options];

    private static readonly HashSet<HttpStatusCode> TransientStatuses =
    [
        HttpStatusCode.RequestTimeout,
        HttpStatusCode.InternalServerError,
        HttpStatusCode.BadGateway,
        HttpStatusCode.ServiceUnavailable,
        HttpStatusCode.GatewayTimeout,
    ];

    private const string TimeoutEvent = "OnTimeout";

    public static ResilienceEventSeverity SeverityOf(SeverityProviderArguments args) =>
        args.Event.EventName == TimeoutEvent ? ResilienceEventSeverity.Warning : args.Event.Severity;

    public static IHttpClientBuilder AddOutboundResilience(this IHttpClientBuilder builder, OutboundPolicy policy)
    {
        AddPipeline(builder, policy);
        return builder;
    }

    public static IHttpClientBuilder AddOutboundResiliencePerService(
        this IHttpClientBuilder builder,
        OutboundPolicy policy,
        Func<HttpRequestMessage, string> serviceOf)
    {
        AddPipeline(builder, policy).SelectPipelineBy(_ => serviceOf);
        return builder;
    }

    private static IHttpResiliencePipelineBuilder AddPipeline(IHttpClientBuilder builder, OutboundPolicy policy)
    {
        builder.ConfigureHttpClient(client => client.Timeout = policy.ClientTimeout);
        builder.AddHttpMessageHandler(static () => new OutboundFailureTranslationHandler());
        var pipeline = builder.AddResilienceHandler(
            PipelineName,
            (pipelineBuilder, context) => Compose(
                pipelineBuilder,
                policy,
                context.ServiceProvider.GetService<OutboundResilienceTiming>() ?? OutboundResilienceTiming.Default));
        if (policy.AttemptTimeout is { } attempt)
            builder.AddHttpMessageHandler(() => new RequestTimeoutHandler(attempt, policy.AttemptReadsTheWholeBody));
        return pipeline;
    }

    internal static void Compose(
        ResiliencePipelineBuilder<HttpResponseMessage> pipeline,
        OutboundPolicy policy,
        OutboundResilienceTiming timing)
    {
        if (policy.TotalTimeout is { } total)
            pipeline.AddTimeout(total);
        if (policy.MaxRetryAttempts > 0)
            pipeline.AddRetry(new HttpRetryStrategyOptions
            {
                MaxRetryAttempts = policy.MaxRetryAttempts,
                BackoffType = DelayBackoffType.Exponential,
                UseJitter = true,
                Delay = timing.FirstRetryDelay,
                MaxDelay = timing.LongestRetryDelay,
                ShouldRetryAfterHeader = policy.RetriesTooManyRequests,
                ShouldHandle = args => ValueTask.FromResult(ShouldRetry(args, policy)),
            });
        pipeline.AddCircuitBreaker(new HttpCircuitBreakerStrategyOptions
        {
            FailureRatio = BreakingFailureRatio,
            MinimumThroughput = BreakingMinimumThroughput,
            SamplingDuration = timing.BreakerSamplingDuration,
            BreakDuration = timing.BreakDuration,
            ShouldHandle = args => ValueTask.FromResult(IsTransientFailure(args.Outcome, tooManyRequestsIsTransient: false)),
        });
    }

    internal static bool IsReplayable(HttpRequestMessage? request) =>
        request is not null
        && (ReplayableMethods.Contains(request.Method) || request.Headers.Contains(IdempotencyKeyHeader));

    internal static bool IsTransientFailure(Outcome<HttpResponseMessage> outcome, bool tooManyRequestsIsTransient)
    {
        if (outcome.Exception is not null)
        {
            return outcome.Exception is HttpRequestException or TimeoutRejectedException;
        }

        return outcome.Result is { } response
            && (TransientStatuses.Contains(response.StatusCode)
                || (tooManyRequestsIsTransient && response.StatusCode == HttpStatusCode.TooManyRequests));
    }

    private static bool ShouldRetry(RetryPredicateArguments<HttpResponseMessage> args, OutboundPolicy policy) =>
        IsReplayable(args.Context.GetRequestMessage())
        && IsTransientFailure(args.Outcome, policy.RetriesTooManyRequests);
}

public sealed class OutboundFailureTranslationHandler : DelegatingHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
    {
        try
        {
            return await base.SendAsync(request, cancellationToken).ConfigureAwait(false);
        }
        catch (BrokenCircuitException ex)
        {
            throw new HttpRequestException(
                $"Calls to {request.RequestUri?.Host} are paused after repeated failures",
                ex,
                HttpStatusCode.ServiceUnavailable);
        }
        catch (TimeoutRejectedException ex)
        {
            throw new HttpRequestException(
                $"Request to {request.RequestUri?.Host} timed out",
                ex,
                HttpStatusCode.GatewayTimeout);
        }
    }
}
