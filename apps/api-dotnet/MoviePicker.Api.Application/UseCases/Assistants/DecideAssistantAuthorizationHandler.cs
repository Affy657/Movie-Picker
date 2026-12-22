using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Assistants;

public sealed class DecideAssistantAuthorizationHandler(
    IAssistantAuthorizationRepository requests,
    IUserRepository users,
    AssistantEndpoints endpoints,
    TimeProvider clock) : IDecideAssistantAuthorizationHandler
{
    public async Task<AssistantAuthorizationDecisionResponse> ApproveAsync(
        string userId, string requestId, string? bindingSecret, bool allowActions, CancellationToken ct = default)
    {
        var (request, now) = await LoadOpenAsync(requestId, bindingSecret, ct);
        await users.RequireAccountAsync(userId, ct);
        var code = AssistantSecrets.Generate(AssistantSecrets.CodePrefix);
        var granted = allowActions && AssistantScopes.AllowsActions(request.RequestedScopes)
            ? AssistantScopes.All
            : AssistantScopes.ReadOnly;
        var decided = request with
        {
            DecidedAt = now,
            UserId = userId,
            GrantedScopes = granted,
            CodeHash = code.Hash,
            CodeExpiresAt = now + AssistantEndpoints.CodeLifetime
        };
        if (!await requests.DecideAsync(decided, ct))
            throw Errors.AssistantAuthorizationExpired();
        return Redirect(request, new("code", code.Plain));
    }

    public async Task<AssistantAuthorizationDecisionResponse> DenyAsync(
        string requestId, string? bindingSecret, CancellationToken ct = default)
    {
        var (request, now) = await LoadOpenAsync(requestId, bindingSecret, ct);
        if (!await requests.DecideAsync(request with { DecidedAt = now }, ct))
            throw Errors.AssistantAuthorizationExpired();
        return Redirect(request, new("error", "access_denied"));
    }

    private async Task<(AssistantAuthorizationRequest Request, DateTimeOffset Now)> LoadOpenAsync(
        string requestId, string? bindingSecret, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var request = await requests.GetAsync(requestId, ct);
        if (request is null || !request.IsOpen(now))
            throw Errors.AssistantAuthorizationExpired();
        if (!AssistantSecrets.HashMatches(bindingSecret, request.BindingHash))
            throw Errors.AssistantAuthorizationOtherBrowser();
        return (request, now);
    }

    private AssistantAuthorizationDecisionResponse Redirect(
        AssistantAuthorizationRequest request, KeyValuePair<string, string?> outcome) =>
        new()
        {
            RedirectUrl = AssistantRedirectUri.WithParameters(request.RedirectUri,
            [
                outcome,
                new("state", request.State),
                new("iss", endpoints.Issuer)
            ])
        };
}
