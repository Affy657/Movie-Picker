using System.Security.Cryptography;
using System.Text;

namespace MoviePicker.Api.Infrastructure.Security;

internal static class SealedPayload
{
    private const byte Version = 1;
    private const int VersionLength = 1;

    private static readonly int NonceLength = AesGcm.NonceByteSizes.MaxSize;
    private static readonly int TagLength = AesGcm.TagByteSizes.MaxSize;
    private static readonly int HeaderLength = VersionLength + NonceLength + TagLength;

    public static byte[] Seal(ReadOnlySpan<byte> key, ReadOnlySpan<byte> plaintext, string context)
    {
        var payload = new byte[HeaderLength + plaintext.Length];
        payload[0] = Version;
        var nonce = payload.AsSpan(VersionLength, NonceLength);
        RandomNumberGenerator.Fill(nonce);

        using var aes = new AesGcm(key, TagLength);
        aes.Encrypt(
            nonce,
            plaintext,
            payload.AsSpan(HeaderLength),
            payload.AsSpan(VersionLength + NonceLength, TagLength),
            Encoding.UTF8.GetBytes(context));
        return payload;
    }

    public static byte[] Open(ReadOnlySpan<byte> key, ReadOnlySpan<byte> payload, string context)
    {
        if (payload.Length < HeaderLength || payload[0] != Version)
            throw new CryptographicException("Sealed payload of an unknown version or cut short.");

        var plaintext = new byte[payload.Length - HeaderLength];
        using var aes = new AesGcm(key, TagLength);
        aes.Decrypt(
            payload.Slice(VersionLength, NonceLength),
            payload[HeaderLength..],
            payload.Slice(VersionLength + NonceLength, TagLength),
            plaintext,
            Encoding.UTF8.GetBytes(context));
        return plaintext;
    }
}
