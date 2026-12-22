namespace MoviePicker.Api.Application.Ports;

public sealed record AssistantClient(string ClientId, string DisplayName, IReadOnlyList<string> RedirectUris);

public interface IAssistantClientRegistry
{
    Task<AssistantClient?> ResolveAsync(string clientId, CancellationToken ct = default);
}
