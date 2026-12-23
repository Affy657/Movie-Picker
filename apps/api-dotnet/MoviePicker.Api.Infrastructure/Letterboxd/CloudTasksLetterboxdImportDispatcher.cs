using System.Globalization;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Infrastructure.Web;

namespace MoviePicker.Api.Infrastructure.Letterboxd;

internal sealed class CloudTasksLetterboxdImportDispatcher(
    HttpClient client,
    IOptions<MoviePickerOptions> options,
    TimeProvider clock) : ILetterboxdImportDispatcher
{
    internal static readonly Uri CloudTasksApi = new("https://cloudtasks.googleapis.com/");

    internal static readonly TimeSpan AttemptTimeout = TimeSpan.FromSeconds(5);

    internal const string StepPath = "/api/v1/scheduler/letterboxd-import-steps";

    private const string InstantFormat = "yyyy-MM-dd'T'HH:mm:ss.fff'Z'";

    public async Task DispatchAsync(string importId, int step, TimeSpan delay, CancellationToken ct = default)
    {
        var settings = options.Value;
        var queue = settings.LetterboxdImportQueue;
        var name = $"{importId}-{step.ToString(CultureInfo.InvariantCulture)}";
        var body = JsonSerializer.SerializeToUtf8Bytes(new StepBody(importId, step));
        var task = new TaskRequest(new QueuedTask(
            $"{queue}/tasks/{name}",
            delay > TimeSpan.Zero
                ? (clock.GetUtcNow() + delay).UtcDateTime.ToString(InstantFormat, CultureInfo.InvariantCulture)
                : null,
            new TaskCall(
                settings.SchedulerOidcAudience + StepPath,
                "POST",
                new Dictionary<string, string> { ["Content-Type"] = "application/json" },
                Convert.ToBase64String(body),
                new TaskIdentity(settings.SchedulerOidcServiceAccount!, settings.SchedulerOidcAudience!))));

        using var request = new HttpRequestMessage(HttpMethod.Post, new Uri($"v2/{queue}/tasks", UriKind.Relative))
        {
            Content = JsonContent.Create(task)
        };
        request.Headers.Add(OutboundResilience.IdempotencyKeyHeader, name);
        using var response = await client.SendAsync(request, ct);
        if (response.StatusCode != HttpStatusCode.Conflict)
            response.EnsureSuccessStatusCode();
    }

    private sealed record StepBody(
        [property: JsonPropertyName("importId")] string ImportId,
        [property: JsonPropertyName("step")] int Step);

    private sealed record TaskRequest([property: JsonPropertyName("task")] QueuedTask Task);

    private sealed record QueuedTask(
        [property: JsonPropertyName("name")] string Name,
        [property: JsonPropertyName("scheduleTime"), JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)] string? ScheduleTime,
        [property: JsonPropertyName("httpRequest")] TaskCall HttpRequest);

    private sealed record TaskCall(
        [property: JsonPropertyName("url")] string Url,
        [property: JsonPropertyName("httpMethod")] string HttpMethod,
        [property: JsonPropertyName("headers")] IReadOnlyDictionary<string, string> Headers,
        [property: JsonPropertyName("body")] string Body,
        [property: JsonPropertyName("oidcToken")] TaskIdentity OidcToken);

    private sealed record TaskIdentity(
        [property: JsonPropertyName("serviceAccountEmail")] string ServiceAccountEmail,
        [property: JsonPropertyName("audience")] string Audience);
}
