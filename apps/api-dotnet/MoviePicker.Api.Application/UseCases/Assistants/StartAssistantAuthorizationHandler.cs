using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Assistants;

public sealed class StartAssistantAuthorizationHandler(
    IAssistantClientRegistry clients,
    IAssistantAuthorizationRepository requests,
    AssistantEndpoints endpoints,
    TimeProvider clock) : IStartAssistantAuthorizationHandler
{
    public async Task<AssistantAuthorizeOutcome> HandleAsync(AssistantAuthorizeQuery query, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(query.ClientId) || string.IsNullOrWhiteSpace(query.RedirectUri))
            throw Errors.AssistantClientNotAllowed();
        var client = await clients.ResolveAsync(query.ClientId, ct) ?? throw Errors.AssistantClientNotAllowed();
        var registeredRedirect = client.RedirectUris
            .Select(registered => AssistantRedirectUri.Resolve(registered, query.RedirectUri))
            .FirstOrDefault(resolved => resolved is not null) ?? throw Errors.AssistantClientNotAllowed();

        var refusal = Refusal(query);
        if (refusal is not null)
            return new AssistantAuthorizeOutcome.ReturnToClient(AssistantRedirectUri.WithParameters(registeredRedirect,
            [
                new("error", refusal.Value.Error),
                new("error_description", refusal.Value.Description),
                new("state", query.State),
                new("iss", endpoints.Issuer)
            ]));

        var now = clock.GetUtcNow();
        var binding = AssistantSecrets.Generate();
        var created = await requests.AddAsync(new AssistantAuthorizationRequest
        {
            ClientId = client.ClientId,
            ClientName = client.DisplayName,
            RedirectUri = query.RedirectUri,
            State = query.State,
            CodeChallenge = query.CodeChallenge!,
            RequestedScopes = AssistantScopes.Requested(query.Scope),
            BindingHash = binding.Hash,
            CreatedAt = now,
            ExpiresAt = now + AssistantEndpoints.RequestLifetime
        }, ct);
        return new AssistantAuthorizeOutcome.AwaitingConsent(created.Id, binding.Plain, created.ExpiresAt);
    }

    private (string Error, string Description)? Refusal(AssistantAuthorizeQuery query)
    {
        if (!string.Equals(query.ResponseType, "code", StringComparison.Ordinal))
            return ("unsupported_response_type", "Only the authorization code flow is supported.");
        if (!string.Equals(query.CodeChallengeMethod, Pkce.S256, StringComparison.Ordinal) || !Pkce.IsWellFormedChallenge(query.CodeChallenge))
            return ("invalid_request", "PKCE with S256 is required.");
        if (!endpoints.NamesThisResource(query.Resource))
            return ("invalid_target", "Unknown resource.");
        return null;
    }
}
