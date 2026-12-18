using Microsoft.AspNetCore.Mvc;
using MoviePicker.Api.Application.UseCases.Assistants;
using MoviePicker.Api.Controllers;
using MoviePicker.Api.Domain.Assistants;
using Xunit;

namespace MoviePicker.Api.Tests.Controllers;

public sealed class AssistantDiscoveryControllerTests
{
    private const string ApiBase = "https://api.example";

    private readonly AssistantDiscoveryController controller = new(new AssistantEndpoints(ApiBase));

    [Fact]
    public void ProtectedResource_NamesTheMcpEndpointAndItsAuthorizationServer()
    {
        var metadata = Assert.IsType<AssistantDiscoveryController.ProtectedResourceMetadata>(
            Assert.IsType<OkObjectResult>(controller.ProtectedResource()).Value);

        Assert.Equal(ApiBase + AssistantEndpoints.McpPath, metadata.Resource);
        Assert.Equal([ApiBase], metadata.AuthorizationServers);
        Assert.Equal(AssistantScopes.All, metadata.ScopesSupported);
        Assert.Equal(["header"], metadata.BearerMethodsSupported);
        Assert.Equal("Movie Picker", metadata.ResourceName);
    }

    [Fact]
    public void AuthorizationServer_AnnouncesPublicClientsWithPkceAndClientMetadataDocuments()
    {
        var metadata = Assert.IsType<AssistantDiscoveryController.AuthorizationServerMetadata>(
            Assert.IsType<OkObjectResult>(controller.AuthorizationServer()).Value);

        Assert.Equal(ApiBase, metadata.Issuer);
        Assert.StartsWith(ApiBase + "/", metadata.AuthorizationEndpoint);
        Assert.StartsWith(ApiBase + "/", metadata.TokenEndpoint);
        Assert.StartsWith(ApiBase + "/", metadata.RevocationEndpoint);
        Assert.Equal(["code"], metadata.ResponseTypesSupported);
        Assert.Equal(["authorization_code", "refresh_token"], metadata.GrantTypesSupported);
        Assert.Equal(["none"], metadata.TokenEndpointAuthMethodsSupported);
        Assert.Equal(["none"], metadata.RevocationEndpointAuthMethodsSupported);
        Assert.Equal([Pkce.S256], metadata.CodeChallengeMethodsSupported);
        Assert.Equal(AssistantScopes.All, metadata.ScopesSupported);
        Assert.True(metadata.ClientIdMetadataDocumentSupported);
        Assert.True(metadata.AuthorizationResponseIssParameterSupported);
    }
}
