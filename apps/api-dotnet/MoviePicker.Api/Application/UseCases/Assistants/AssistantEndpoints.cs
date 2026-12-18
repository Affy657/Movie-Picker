namespace MoviePicker.Api.Application.UseCases.Assistants;

public sealed record AssistantEndpoints(string ApiBaseUrl)
{
    public const string McpPath = "/mcp";
    public const string OAuthSegment = "oauth";
    public const string AuthorizeSegment = "authorize";
    public const string TokenSegment = "token";
    public const string RevokeSegment = "revoke";
    public const string WellKnownSegment = ".well-known";
    public const string AuthorizationServerMetadataSegment = "oauth-authorization-server";
    public const string ProtectedResourceMetadataSegment = "oauth-protected-resource";

    public static readonly TimeSpan RequestLifetime = TimeSpan.FromMinutes(10);
    public static readonly TimeSpan CodeLifetime = TimeSpan.FromMinutes(1);
    public static readonly TimeSpan AccessTokenLifetime = TimeSpan.FromHours(1);
    public static readonly TimeSpan ConnectionLifetime = TimeSpan.FromDays(30);

    public string Issuer => ApiBaseUrl;
    public string Resource => ApiBaseUrl + McpPath;
    public string ResourceMetadata => $"{ApiBaseUrl}/{WellKnownSegment}/{ProtectedResourceMetadataSegment}{McpPath}";
    public string AuthorizationEndpoint => $"{ApiBaseUrl}/{OAuthSegment}/{AuthorizeSegment}";
    public string TokenEndpoint => $"{ApiBaseUrl}/{OAuthSegment}/{TokenSegment}";
    public string RevocationEndpoint => $"{ApiBaseUrl}/{OAuthSegment}/{RevokeSegment}";

    public bool NamesThisResource(string? resource) =>
        resource is null || string.Equals(resource.TrimEnd('/'), Resource, StringComparison.Ordinal);
}
