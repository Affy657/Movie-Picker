namespace MoviePicker.Api.Application.Ports;

public sealed record PasskeyRegistrant(string UserHandle, string Email, string DisplayName);

public sealed record PasskeyCeremonyStart(string Options, string State);

public sealed record RegisteredPasskey(
    string CredentialId,
    byte[] PublicKey,
    uint SignCount,
    Guid Aaguid,
    IReadOnlyList<string> Transports);

public sealed record PasskeyAssertionClaim(string CredentialId, string? UserHandle);

public interface IPasskeyCeremony
{
    PasskeyCeremonyStart StartRegistration(PasskeyRegistrant registrant, IReadOnlyList<string> excludedCredentialIds);

    Task<RegisteredPasskey> FinishRegistrationAsync(string state, string credential, CancellationToken ct = default);

    PasskeyCeremonyStart StartAssertion();

    PasskeyAssertionClaim? ReadAssertion(string credential);

    Task<uint> FinishAssertionAsync(
        string state,
        string credential,
        byte[] storedPublicKey,
        uint storedSignCount,
        string userHandle,
        CancellationToken ct = default);
}
