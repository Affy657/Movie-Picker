using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;

namespace MoviePicker.Api.Application.DTOs;

public sealed class AssistantAuthorizationResponse
{
    public string Id { get; init; } = string.Empty;
    public string ClientName { get; init; } = string.Empty;
    public string ReturnHost { get; init; } = string.Empty;
    public bool ReturnsToThisDevice { get; init; }
    public bool RequestsActions { get; init; }
    public DateTimeOffset ExpiresAt { get; init; }
}

public sealed class ApproveAssistantAuthorizationRequest
{
    [Required]
    [JsonRequired]
    public bool AllowActions { get; init; }
}

public sealed class AssistantAuthorizationDecisionResponse
{
    public string RedirectUrl { get; init; } = string.Empty;
}

public sealed class AssistantConnectionResponse
{
    public string Id { get; init; } = string.Empty;
    public string ClientName { get; init; } = string.Empty;
    public bool CanAct { get; init; }
    public DateTimeOffset ConnectedAt { get; init; }
    public DateTimeOffset LastUsedAt { get; init; }
}

public sealed class AssistantConnectionListResponse
{
    public IReadOnlyList<AssistantConnectionResponse> Items { get; init; } = Array.Empty<AssistantConnectionResponse>();
}
