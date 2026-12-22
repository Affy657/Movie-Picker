using System.Buffers.Text;
using System.Security.Cryptography;
using System.Text;

namespace MoviePicker.Api.Domain.Assistants;

public static class Pkce
{
    public const string S256 = "S256";

    private const int MinVerifierLength = 43;
    private const int MaxVerifierLength = 128;

    public static bool IsWellFormedChallenge(string? challenge) =>
        challenge is { Length: MinVerifierLength } && challenge.All(IsUnreserved);

    public static bool Verifies(string? verifier, string challenge)
    {
        if (verifier is null || verifier.Length is < MinVerifierLength or > MaxVerifierLength || !verifier.All(IsUnreserved))
            return false;
        var computed = Base64Url.EncodeToString(SHA256.HashData(Encoding.ASCII.GetBytes(verifier)));
        return CryptographicOperations.FixedTimeEquals(Encoding.ASCII.GetBytes(computed), Encoding.ASCII.GetBytes(challenge));
    }

    private static bool IsUnreserved(char c) =>
        char.IsAsciiLetterOrDigit(c) || c is '-' or '.' or '_' or '~';
}
