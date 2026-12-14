using Microsoft.AspNetCore.DataProtection.XmlEncryption;
using Microsoft.Extensions.Configuration;

namespace MoviePicker.Api.Infrastructure.Security;

public sealed class DataProtectionKeyEncryptionKey
{
    public const string ConfigurationKey = "DATA_PROTECTION_KEY_ENCRYPTION_KEY";

    private const int KeySizeInBytes = 32;

    private readonly byte[]? _key;

    private DataProtectionKeyEncryptionKey(byte[]? key)
    {
        _key = key;
    }

    public bool IsConfigured => _key is not null;

    public static DataProtectionKeyEncryptionKey From(IConfiguration configuration)
    {
        var value = configuration[ConfigurationKey];
        if (string.IsNullOrWhiteSpace(value))
            return new DataProtectionKeyEncryptionKey(null);

        var key = new byte[KeySizeInBytes];
        if (!Convert.TryFromBase64String(value.Trim(), key, out var written) || written != KeySizeInBytes)
            throw new InvalidOperationException(
                $"{ConfigurationKey} must be {KeySizeInBytes} random bytes encoded in base64 (openssl rand -base64 {KeySizeInBytes}).");
        return new DataProtectionKeyEncryptionKey(key);
    }

    public IXmlEncryptor? CreateEncryptor() => _key is null ? null : new AesGcmXmlEncryptor(_key);

    internal byte[] RequireKey() =>
        _key ?? throw new InvalidOperationException(
            $"The Data Protection key ring holds keys sealed with {ConfigurationKey}, which is not set: mount the secret again.");
}
