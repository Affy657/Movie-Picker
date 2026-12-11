using MoviePicker.Api.Domain.Streaming;

namespace MoviePicker.Api.Application.DTOs;

public sealed class StreamingLinksResponse
{
    public IReadOnlyList<StreamingLinkResponse> Links { get; init; } = Array.Empty<StreamingLinkResponse>();

    public IReadOnlyList<StreamingBundleResponse> Bundles { get; init; } = Array.Empty<StreamingBundleResponse>();
}

public sealed class StreamingLinkResponse
{
    public int ProviderId { get; init; }

    public StreamingAccess Access { get; init; }

    public string Url { get; init; } = string.Empty;

    public decimal? Price { get; init; }

    public string? Currency { get; init; }
}

public sealed class StreamingBundleResponse
{
    public int HostProviderId { get; init; }

    public string HostName { get; init; } = string.Empty;

    public string HostLogoPath { get; init; } = string.Empty;

    public int IncludedProviderId { get; init; }

    public string IncludedName { get; init; } = string.Empty;

    public string Url { get; init; } = string.Empty;
}
