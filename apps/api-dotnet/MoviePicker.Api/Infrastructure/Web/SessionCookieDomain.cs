namespace MoviePicker.Api.Infrastructure.Web;

public static class SessionCookieDomain
{
    private const int LabelsOfARegistrableDomain = 2;

    public static string? Of(string? webBaseUrl, string? apiBaseUrl)
    {
        if (HostOf(webBaseUrl) is not { } web || HostOf(apiBaseUrl) is not { } api || web == api)
            return null;

        var webLabels = web.Split('.');
        var apiLabels = api.Split('.');
        var shared = 0;
        while (shared < Math.Min(webLabels.Length, apiLabels.Length)
            && webLabels[^(shared + 1)] == apiLabels[^(shared + 1)])
            shared++;

        return shared >= LabelsOfARegistrableDomain ? string.Join('.', webLabels[^shared..]) : null;
    }

    private static string? HostOf(string? baseUrl) =>
        Uri.TryCreate(baseUrl?.Trim(), UriKind.Absolute, out var uri)
        && uri.HostNameType == UriHostNameType.Dns
        && uri.Host.Contains('.')
            ? uri.IdnHost.ToLowerInvariant()
            : null;
}
