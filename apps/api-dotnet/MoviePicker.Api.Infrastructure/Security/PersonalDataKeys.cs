using System.Security.Cryptography;
using System.Text;

namespace MoviePicker.Api.Infrastructure.Security;

public sealed class PersonalDataKeys
{
    internal const int KeyLength = 32;

    private readonly byte[] _wrappingKey;
    private readonly byte[] _fingerprintKey;

    private PersonalDataKeys(byte[] wrappingKey, byte[] fingerprintKey)
    {
        _wrappingKey = wrappingKey;
        _fingerprintKey = fingerprintKey;
    }

    public static PersonalDataKeys FromMaster(byte[] master)
    {
        ArgumentNullException.ThrowIfNull(master);
        if (master.Length != KeyLength)
            throw new ArgumentException($"The personal data master key must be {KeyLength} bytes.", nameof(master));
        return new PersonalDataKeys(
            Derive(master, "MoviePicker.AccountKeyWrapping.v1"),
            Derive(master, "MoviePicker.EmailFingerprint.v1"));
    }

    public byte[] CreateAccountKey(string accountId)
    {
        var key = RandomNumberGenerator.GetBytes(KeyLength);
        var wrapped = SealedPayload.Seal(_wrappingKey, key, ContextOf(accountId));
        CryptographicOperations.ZeroMemory(key);
        return wrapped;
    }

    public AccountCipher OpenAccountKey(string accountId, byte[] wrappedKey) =>
        new(SealedPayload.Open(_wrappingKey, wrappedKey, ContextOf(accountId)), accountId);

    public string FingerprintOf(string email) =>
        Convert.ToHexStringLower(HMACSHA256.HashData(
            _fingerprintKey,
            Encoding.UTF8.GetBytes(email.Trim().ToLowerInvariant())));

    private static byte[] Derive(byte[] master, string purpose) =>
        HKDF.DeriveKey(HashAlgorithmName.SHA256, master, KeyLength, info: Encoding.UTF8.GetBytes(purpose));

    private static string ContextOf(string accountId) => $"MoviePicker.AccountKey.v1|{accountId}";
}
