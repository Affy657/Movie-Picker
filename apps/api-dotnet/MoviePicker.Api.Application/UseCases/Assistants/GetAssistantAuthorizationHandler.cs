using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Assistants;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Assistants;

public sealed class GetAssistantAuthorizationHandler(
    IAssistantAuthorizationRepository requests,
    TimeProvider clock) : IGetAssistantAuthorizationHandler
{
    public async Task<AssistantAuthorizationResponse> HandleAsync(string requestId, CancellationToken ct = default)
    {
        var request = await requests.GetAsync(requestId, ct);
        if (request is null || !request.IsOpen(clock.GetUtcNow()))
            throw Errors.AssistantAuthorizationExpired();
        var redirect = new Uri(request.RedirectUri);
        return new AssistantAuthorizationResponse
        {
            Id = request.Id,
            ClientName = request.ClientName,
            ReturnHost = redirect.Host,
            ReturnsToThisDevice = AssistantRedirectUri.IsLoopback(request.RedirectUri),
            RequestsActions = AssistantScopes.AllowsActions(request.RequestedScopes),
            ExpiresAt = request.ExpiresAt
        };
    }
}
