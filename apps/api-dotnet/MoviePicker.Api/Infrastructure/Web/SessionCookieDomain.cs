using Microsoft.AspNetCore.Http;

namespace MoviePicker.Api.Infrastructure.Web;

public static class SessionCookieDomain
{
    private const int LabelsOfARegistrableDomain = 2;
    private static readonly PathString ApiPath = new("/" + ApiRoutePrefix.V1);
    private static readonly PathString LongerApiPath = new("/" + ApiRoutePrefix.V1 + "/");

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

    public static string? PathFor(string? cookieDomain) =>
        cookieDomain switch
        {
            null => null,
            _ when cookieDomain.Split('.').Length > LabelsOfARegistrableDomain => LongerApiPath.Value,
            _ => ApiPath.Value
        };

    private static string? HostOf(string? baseUrl) =>
        Uri.TryCreate(baseUrl?.Trim(), UriKind.Absolute, out var uri)
        && uri.HostNameType == UriHostNameType.Dns
        && uri.Host.Contains('.')
            ? uri.IdnHost.ToLowerInvariant()
            : null;
}
