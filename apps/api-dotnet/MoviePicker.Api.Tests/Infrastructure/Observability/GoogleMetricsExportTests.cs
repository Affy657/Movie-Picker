using System.Diagnostics.Metrics;
using System.Net;
using System.Text;
using MoviePicker.Api.Infrastructure.Observability;
using OpenTelemetry;
using OpenTelemetry.Exporter;
using OpenTelemetry.Metrics;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Observability;

public sealed class GoogleMetricsExportTests
{
    private const int GooglePointLimit = 200;

    private sealed class PointLimitedTelemetryApi : HttpMessageHandler
    {
        public List<int> AcceptedRequestSizes { get; } = [];

        public int Refusals { get; private set; }

        public List<string?> Authorizations { get; } = [];

        public HttpStatusCode? Outage { get; set; }

        public byte[]? LastBody { get; private set; }

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            Task.FromResult(Send(request, cancellationToken));

        protected override HttpResponseMessage Send(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            if (request.RequestUri!.Host == GoogleMetadataAccessTokenHandler.MetadataHost)
            {
                return new HttpResponseMessage(HttpStatusCode.OK)
                {
                    Content = new StringContent("""{"access_token":"token","expires_in":3599,"token_type":"Bearer"}""", Encoding.UTF8, "application/json"),
                };
            }

            Authorizations.Add(request.Headers.Authorization?.ToString());
            using var body = new MemoryStream();
            request.Content!.ReadAsStream(cancellationToken).CopyTo(body);
            LastBody = body.ToArray();
            if (Outage is { } outage)
                return new HttpResponseMessage(outage);
            var points = OtlpMetricsRequest.DataPointCount(body.ToArray());
            if (points > GooglePointLimit)
            {
                Refusals++;
                return new HttpResponseMessage(HttpStatusCode.BadRequest);
            }

            AcceptedRequestSizes.Add(points);
            return new HttpResponseMessage(HttpStatusCode.OK);
        }
    }

    private static MeterProvider ExportingTo(PointLimitedTelemetryApi google, params string[] meters) =>
        Sdk.CreateMeterProviderBuilder()
            .AddMeter(meters)
            .AddOtlpExporter((options, reader) =>
            {
                options.Endpoint = new Uri("https://telemetry.googleapis.com/v1/metrics");
                options.Protocol = OtlpExportProtocol.HttpProtobuf;
                options.HttpClientFactory = () => OpenTelemetrySetup.GoogleMetricsClient(google);
                reader.PeriodicExportingMetricReaderOptions.ExportIntervalMilliseconds = int.MaxValue;
            })
            .Build();

    [Fact]
    public void MetricsAboveTheGooglePointLimit_AreSentInRequestsGoogleAccepts()
    {
        var google = new PointLimitedTelemetryApi();
        using var meter = new Meter("MoviePicker.Tests.ManyRoutes");
        using var provider = ExportingTo(google, meter.Name);
        var requests = meter.CreateCounter<long>("requests");
        for (var route = 0; route < 450; route++)
            requests.Add(1, new KeyValuePair<string, object?>("route", $"/api/v1/r{route}"));

        provider.ForceFlush();

        Assert.Equal(0, google.Refusals);
        Assert.Equal(450, google.AcceptedRequestSizes.Sum());
        Assert.All(google.AcceptedRequestSizes, size => Assert.InRange(size, 1, GooglePointLimit));
        Assert.All(google.Authorizations, authorization => Assert.Equal("Bearer token", authorization));
    }

    [Fact]
    public async Task AsynchronousSend_SplitsTheRequestToo()
    {
        var google = new PointLimitedTelemetryApi();
        using var client = OpenTelemetrySetup.GoogleMetricsClient(google);

        using var response = await client.SendAsync(MetricsRequest(RequestOf(450)));

        Assert.True(response.IsSuccessStatusCode);
        Assert.Equal(450, google.AcceptedRequestSizes.Sum());
        Assert.Equal(3, google.AcceptedRequestSizes.Count);
    }

    [Fact]
    public void RefusedPart_FailsTheExportWithoutSendingTheRest()
    {
        var google = new PointLimitedTelemetryApi { Outage = HttpStatusCode.ServiceUnavailable };
        using var client = OpenTelemetrySetup.GoogleMetricsClient(google);

        using var response = client.Send(MetricsRequest(RequestOf(450)));

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.Single(google.Authorizations);
    }

    [Fact]
    public async Task BodyThatIsNotAnOtlpRequest_IsSentUnchanged()
    {
        var google = new PointLimitedTelemetryApi { Outage = HttpStatusCode.OK };
        using var client = OpenTelemetrySetup.GoogleMetricsClient(google);
        byte[] unreadable = [0x0A, 0x7F, 0x01];

        using var response = await client.SendAsync(MetricsRequest(unreadable));

        Assert.Equal(unreadable, google.LastBody);
    }

    private static byte[] RequestOf(int points)
    {
        var capture = new PointLimitedTelemetryApi { Outage = HttpStatusCode.OK };
        using var meter = new Meter($"MoviePicker.Tests.Capture{points}");
        using var provider = Sdk.CreateMeterProviderBuilder()
            .AddMeter(meter.Name)
            .AddOtlpExporter((options, reader) =>
            {
                options.Endpoint = new Uri("https://telemetry.googleapis.com/v1/metrics");
                options.Protocol = OtlpExportProtocol.HttpProtobuf;
                options.HttpClientFactory = () => new HttpClient(capture);
                reader.PeriodicExportingMetricReaderOptions.ExportIntervalMilliseconds = int.MaxValue;
            })
            .Build();
        var requests = meter.CreateCounter<long>("requests");
        for (var route = 0; route < points; route++)
            requests.Add(1, new KeyValuePair<string, object?>("route", route));
        provider.ForceFlush();
        return capture.LastBody!;
    }

    private static HttpRequestMessage MetricsRequest(byte[] body) =>
        new(HttpMethod.Post, "https://telemetry.googleapis.com/v1/metrics")
        {
            Content = new ByteArrayContent(body) { Headers = { ContentType = new("application/x-protobuf") } },
        };

    [Fact]
    public void MetricsOfEveryKindAndScope_AreAllSentOnceSplit()
    {
        var google = new PointLimitedTelemetryApi();
        using var votes = new Meter("MoviePicker.Tests.Votes");
        using var latency = new Meter("MoviePicker.Tests.Latency");
        using var provider = ExportingTo(google, votes.Name, latency.Name);
        var cast = votes.CreateCounter<long>("votes");
        var duration = latency.CreateHistogram<double>("duration");
        var open = votes.CreateUpDownCounter<long>("open");
        votes.CreateObservableGauge("queue", () => Enumerable.Range(0, 60).Select(i => new Measurement<long>(i, new KeyValuePair<string, object?>("shard", i))));
        for (var i = 0; i < 150; i++)
        {
            cast.Add(1, new KeyValuePair<string, object?>("event", i));
            duration.Record(i / 10d, new KeyValuePair<string, object?>("route", i));
            open.Add(1, new KeyValuePair<string, object?>("event", i % 30));
        }

        provider.ForceFlush();

        Assert.Equal(0, google.Refusals);
        Assert.Equal(150 + 150 + 30 + 60, google.AcceptedRequestSizes.Sum());
    }

    [Fact]
    public void MetricsUnderTheLimit_LeaveInOneRequest()
    {
        var google = new PointLimitedTelemetryApi();
        using var meter = new Meter("MoviePicker.Tests.FewRoutes");
        using var provider = ExportingTo(google, meter.Name);
        var requests = meter.CreateCounter<long>("requests");
        for (var route = 0; route < 20; route++)
            requests.Add(1, new KeyValuePair<string, object?>("route", $"/api/v1/r{route}"));

        provider.ForceFlush();

        Assert.Equal([20], google.AcceptedRequestSizes);
    }
}
