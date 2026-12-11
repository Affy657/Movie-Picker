namespace MoviePicker.Api.Domain.Streaming;

public sealed record StreamingLink(int ProviderId, StreamingAccess Access, string Url, decimal? Price, string? Currency);

public sealed record StreamingBundle(int HostProviderId, string HostName, int IncludedProviderId, string IncludedName, string Url);

public sealed record StreamingLinks(IReadOnlyList<StreamingLink> Links, IReadOnlyList<StreamingBundle> Bundles)
{
    public static readonly StreamingLinks None = new([], []);
}
