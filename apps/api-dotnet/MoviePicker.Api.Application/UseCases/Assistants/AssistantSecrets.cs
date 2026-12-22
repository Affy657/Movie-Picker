using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;

namespace MoviePicker.Api.Application.UseCases.Assistants;

public static class AssistantSecrets
{
    public const string AccessTokenPrefix = "mpat_";
    public const string RefreshTokenPrefix = "mprt_";
    public const string CodePrefix = "mpac_";

    public static (string Plain, string Hash) Generate(string prefix = "")
    {
        Span<byte> bytes = stackalloc byte[32];
        RandomNumberGenerator.Fill(bytes);
        var plain = prefix + Base64Url.EncodeToString(bytes);
        return (plain, Hash(plain));
    }

    public static string Hash(string plain) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(plain))).ToLowerInvariant();

    public static bool HashMatches(string? plain, string expectedHash) =>
        plain is not null
        && CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(Hash(plain)), Encoding.ASCII.GetBytes(expectedHash));
}
