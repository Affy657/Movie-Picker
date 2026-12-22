namespace MoviePicker.Api.Domain.Assistants;

public static class AssistantRedirectUri
{
    private static readonly string[] LoopbackHosts = ["localhost", "127.0.0.1", "[::1]"];

    public static bool IsLoopback(string uri) =>
        Uri.TryCreate(uri, UriKind.Absolute, out var parsed) && IsLoopback(parsed);

    public static string? Resolve(string registered, string requested)
    {
        if (string.Equals(registered, requested, StringComparison.Ordinal))
            return registered;
        if (!Uri.TryCreate(registered, UriKind.Absolute, out var expected) || !Uri.TryCreate(requested, UriKind.Absolute, out var actual))
            return null;
        var sameLoopbackTarget = IsLoopback(expected)
            && IsLoopback(actual)
            && string.Equals(expected.Host, actual.Host, StringComparison.OrdinalIgnoreCase)
            && string.Equals(expected.PathAndQuery, actual.PathAndQuery, StringComparison.Ordinal)
            && string.IsNullOrEmpty(actual.Fragment);
        return sameLoopbackTarget ? new UriBuilder(expected) { Port = actual.Port }.Uri.AbsoluteUri : null;
    }

    public static string WithParameters(string redirectUri, IEnumerable<KeyValuePair<string, string?>> parameters)
    {
        var query = string.Join('&', parameters
            .Where(p => p.Value is not null)
            .Select(p => $"{Uri.EscapeDataString(p.Key)}={Uri.EscapeDataString(p.Value!)}"));
        if (query.Length == 0)
            return redirectUri;
        var target = redirectUri.Split('?', 2);
        return target[0] + $"?{string.Join('&', target.Skip(1).Append(query))}";
    }

    private static bool IsLoopback(Uri uri) =>
        uri.Scheme == Uri.UriSchemeHttp && LoopbackHosts.Contains(uri.Host, StringComparer.OrdinalIgnoreCase);
}
