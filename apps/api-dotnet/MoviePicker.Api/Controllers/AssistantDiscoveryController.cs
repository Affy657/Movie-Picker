using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Mvc;
using MoviePicker.Api.Application.UseCases.Assistants;
using MoviePicker.Api.Domain.Assistants;

namespace MoviePicker.Api.Controllers;

[ApiController]
[ApiExplorerSettings(IgnoreApi = true)]
[Route(AssistantEndpoints.WellKnownSegment)]
public sealed class AssistantDiscoveryController(AssistantEndpoints endpoints) : ControllerBase
{
    public sealed record ProtectedResourceMetadata(
        [property: JsonPropertyName("resource")] string Resource,
        [property: JsonPropertyName("authorization_servers")] IReadOnlyList<string> AuthorizationServers,
        [property: JsonPropertyName("scopes_supported")] IReadOnlyList<string> ScopesSupported,
        [property: JsonPropertyName("bearer_methods_supported")] IReadOnlyList<string> BearerMethodsSupported,
        [property: JsonPropertyName("resource_name")] string ResourceName);

    public sealed record AuthorizationServerMetadata(
        [property: JsonPropertyName("issuer")] string Issuer,
        [property: JsonPropertyName("authorization_endpoint")] string AuthorizationEndpoint,
        [property: JsonPropertyName("token_endpoint")] string TokenEndpoint,
        [property: JsonPropertyName("revocation_endpoint")] string RevocationEndpoint,
        [property: JsonPropertyName("scopes_supported")] IReadOnlyList<string> ScopesSupported,
        [property: JsonPropertyName("response_types_supported")] IReadOnlyList<string> ResponseTypesSupported,
        [property: JsonPropertyName("grant_types_supported")] IReadOnlyList<string> GrantTypesSupported,
        [property: JsonPropertyName("token_endpoint_auth_methods_supported")] IReadOnlyList<string> TokenEndpointAuthMethodsSupported,
        [property: JsonPropertyName("revocation_endpoint_auth_methods_supported")] IReadOnlyList<string> RevocationEndpointAuthMethodsSupported,
        [property: JsonPropertyName("code_challenge_methods_supported")] IReadOnlyList<string> CodeChallengeMethodsSupported,
        [property: JsonPropertyName("client_id_metadata_document_supported")] bool ClientIdMetadataDocumentSupported,
        [property: JsonPropertyName("authorization_response_iss_parameter_supported")] bool AuthorizationResponseIssParameterSupported);

    private static readonly string[] NoClientAuthentication = ["none"];

    [HttpGet(AssistantEndpoints.ProtectedResourceMetadataSegment)]
    [HttpGet(AssistantEndpoints.ProtectedResourceMetadataSegment + AssistantEndpoints.McpPath)]
    public IActionResult ProtectedResource() =>
        Ok(new ProtectedResourceMetadata(
            endpoints.Resource,
            [endpoints.Issuer],
            AssistantScopes.All,
            ["header"],
            "Movie Picker"));

    [HttpGet(AssistantEndpoints.AuthorizationServerMetadataSegment)]
    public IActionResult AuthorizationServer() =>
        Ok(new AuthorizationServerMetadata(
            endpoints.Issuer,
            endpoints.AuthorizationEndpoint,
            endpoints.TokenEndpoint,
            endpoints.RevocationEndpoint,
            AssistantScopes.All,
            ["code"],
            ["authorization_code", "refresh_token"],
            NoClientAuthentication,
            NoClientAuthentication,
            [Pkce.S256],
            true,
            true));
}
