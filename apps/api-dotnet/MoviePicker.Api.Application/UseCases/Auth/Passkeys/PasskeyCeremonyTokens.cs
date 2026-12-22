using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text.Json;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Auth.Passkeys;

public enum PasskeyCeremonyKind
{
    Registration,
    SignIn,
    SignUp
}

public sealed record PasskeyCeremonyTicket(
    string Id,
    PasskeyCeremonyKind Kind,
    string State,
    string? UserId = null,
    string? UserHandle = null,
    string? Email = null,
    string? DisplayName = null);

public sealed class PasskeyCeremonyTokens
{
    public const string Purpose = "MoviePicker.Passkeys.Ceremony";

    public static readonly TimeSpan Lifetime = TimeSpan.FromMinutes(5);

    private const int IdEntropyBytes = 18;

    private readonly ISecretSealer _sealer;
    private readonly IRateLimitCounterStore _redeemed;
    private readonly TimeProvider _clock;

    public PasskeyCeremonyTokens(ISecretSealer sealer, IRateLimitCounterStore redeemed, TimeProvider clock)
    {
        _sealer = sealer;
        _redeemed = redeemed;
        _clock = clock;
    }

    public static string NewId() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(IdEntropyBytes));

    public string Issue(PasskeyCeremonyTicket ticket) =>
        _sealer.Seal(Purpose, JsonSerializer.Serialize(ticket), _clock.GetUtcNow() + Lifetime);

    public async Task<PasskeyCeremonyTicket> RedeemAsync(string token, PasskeyCeremonyKind kind, CancellationToken ct = default)
    {
        var ticket = Open(token);
        if (ticket is null || ticket.Kind != kind)
            throw Errors.PasskeyCeremonyExpired();

        var uses = await _redeemed.IncrementAsync($"passkey-ceremony|{ticket.Id}", _clock.GetUtcNow() + Lifetime, ct);
        if (uses > 1)
            throw Errors.PasskeyCeremonyExpired();
        return ticket;
    }

    private PasskeyCeremonyTicket? Open(string token)
    {
        if (string.IsNullOrEmpty(token))
            return null;
        var payload = _sealer.TryOpen(Purpose, token);
        if (payload is null)
            return null;
        try
        {
            return JsonSerializer.Deserialize<PasskeyCeremonyTicket>(payload);
        }
        catch (JsonException)
        {
            return null;
        }
    }
}
