using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Tests.Builders;

public sealed record SharedQuotaCall(string Scope, string Subject, int Limit, TimeSpan Window);

public sealed record SharedQuotaRelease(string Scope, string Subject, TimeSpan Window);

public sealed class RecordingSharedQuota : ISharedQuota
{
    public bool Allows { get; set; } = true;

    public HashSet<string> ExhaustedScopes { get; } = new(StringComparer.Ordinal);

    public List<SharedQuotaCall> Calls { get; } = [];

    public Task<bool> TryConsumeAsync(string scope, string subject, int limit, TimeSpan window, CancellationToken ct = default)
    {
        Calls.Add(new SharedQuotaCall(scope, subject, limit, window));
        return Task.FromResult(Allows && !ExhaustedScopes.Contains(scope));
    }

    public List<SharedQuotaRelease> Releases { get; } = [];

    public Task ReleaseAsync(string scope, string subject, TimeSpan window, CancellationToken ct = default)
    {
        Releases.Add(new SharedQuotaRelease(scope, subject, window));
        return Task.CompletedTask;
    }
}
