using System.Buffers.Text;
using System.Security.Cryptography;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Passkeys;

namespace MoviePicker.Api.Application.UseCases.Auth.Passkeys;

public static class PasskeyMapping
{
    private const int UserHandleBytes = 32;
    private const int PasskeyIdBytes = 12;

    public static string NewUserHandle() => Base64Url.EncodeToString(RandomNumberGenerator.GetBytes(UserHandleBytes));

    public static Passkey NewPasskey(RegisteredPasskey registered, string? userAgent, DateTimeOffset now)
    {
        var device = UserAgentDevice.Parse(userAgent);
        return new Passkey
        {
            Id = Convert.ToHexStringLower(RandomNumberGenerator.GetBytes(PasskeyIdBytes)),
            CredentialId = registered.CredentialId,
            PublicKey = registered.PublicKey,
            SignCount = registered.SignCount,
            Aaguid = registered.Aaguid,
            Authenticator = PasskeyAuthenticators.FromAaguid(registered.Aaguid),
            Browser = device.Browser,
            OperatingSystem = device.OperatingSystem,
            Transports = registered.Transports,
            CreatedAt = now
        };
    }

    public static PasskeyResponse ToResponse(Passkey passkey) => new()
    {
        Id = passkey.Id,
        Name = passkey.Name,
        Authenticator = passkey.Authenticator,
        Browser = passkey.Browser,
        OperatingSystem = passkey.OperatingSystem,
        CreatedAt = passkey.CreatedAt,
        LastUsedAt = passkey.LastUsedAt
    };
}
