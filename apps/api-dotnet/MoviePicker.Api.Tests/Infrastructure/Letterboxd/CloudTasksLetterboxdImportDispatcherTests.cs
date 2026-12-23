using System.Net;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Letterboxd;
using MoviePicker.Api.Infrastructure.Web;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Letterboxd;

public sealed class CloudTasksLetterboxdImportDispatcherTests
{
    private const string Queue = "projects/p/locations/l/queues/letterboxd";

    private static readonly DateTimeOffset Now = new(2026, 12, 23, 10, 0, 0, TimeSpan.Zero);

    private sealed class QueueApi(HttpStatusCode answer) : HttpMessageHandler
    {
        public Uri? Address { get; private set; }

        public string? IdempotencyKey { get; private set; }

        public JsonElement Task { get; private set; }

        protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken)
        {
            Address = request.RequestUri;
            IdempotencyKey = request.Headers.GetValues(OutboundResilience.IdempotencyKeyHeader).Single();
            Task = JsonElement.Parse(await request.Content!.ReadAsStringAsync(cancellationToken)).GetProperty("task");
            return new HttpResponseMessage(answer);
        }
    }

    private static CloudTasksLetterboxdImportDispatcher Dispatcher(QueueApi api) => new(
        new HttpClient(api) { BaseAddress = CloudTasksLetterboxdImportDispatcher.CloudTasksApi },
        Options.Create(new MoviePickerOptions
        {
            LetterboxdImportQueue = Queue,
            SchedulerOidcAudience = "https://api.example.test",
            SchedulerOidcServiceAccount = "tasks@example.test"
        }),
        new MovableClock(Now));

    [Fact]
    public async Task DispatchAsync_QueuesASignedCallToTheStepRoute()
    {
        var api = new QueueApi(HttpStatusCode.OK);

        await Dispatcher(api).DispatchAsync("abc", 4, TimeSpan.Zero);

        Assert.Equal($"https://cloudtasks.googleapis.com/v2/{Queue}/tasks", api.Address!.ToString());
        Assert.Equal($"{Queue}/tasks/abc-4", api.Task.GetProperty("name").GetString());
        Assert.Equal("abc-4", api.IdempotencyKey);
        Assert.False(api.Task.TryGetProperty("scheduleTime", out _));
        var call = api.Task.GetProperty("httpRequest");
        Assert.Equal("https://api.example.test/api/v1/scheduler/letterboxd-import-steps", call.GetProperty("url").GetString());
        Assert.Equal("POST", call.GetProperty("httpMethod").GetString());
        Assert.Equal("application/json", call.GetProperty("headers").GetProperty("Content-Type").GetString());
        Assert.Equal(
            """{"importId":"abc","step":4}""",
            Encoding.UTF8.GetString(Convert.FromBase64String(call.GetProperty("body").GetString()!)));
        Assert.Equal("tasks@example.test", call.GetProperty("oidcToken").GetProperty("serviceAccountEmail").GetString());
        Assert.Equal("https://api.example.test", call.GetProperty("oidcToken").GetProperty("audience").GetString());
    }

    [Fact]
    public async Task DispatchAsync_ADelayedStep_CarriesItsInstant()
    {
        var api = new QueueApi(HttpStatusCode.OK);

        await Dispatcher(api).DispatchAsync("abc", 4, TimeSpan.FromMinutes(5));

        Assert.Equal("2026-12-23T10:05:00.000Z", api.Task.GetProperty("scheduleTime").GetString());
    }

    [Fact]
    public async Task DispatchAsync_AStepAlreadyQueued_IsNotAFailure_ARefusalIs()
    {
        await Dispatcher(new QueueApi(HttpStatusCode.Conflict)).DispatchAsync("abc", 4, TimeSpan.Zero);

        await Assert.ThrowsAsync<HttpRequestException>(() =>
            Dispatcher(new QueueApi(HttpStatusCode.Forbidden)).DispatchAsync("abc", 4, TimeSpan.Zero));
    }
}
