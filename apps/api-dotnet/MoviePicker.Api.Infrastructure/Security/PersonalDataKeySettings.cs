using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;

namespace MoviePicker.Api.Infrastructure.Security;

public sealed class PersonalDataKeySettings
{
    public const string MasterKeyVariable = "PERSONAL_DATA_MASTER_KEY";
    public const string KmsKeyVariable = "PERSONAL_DATA_KMS_KEY";

    private PersonalDataKeySettings(byte[]? masterKey, string? kmsKeyName)
    {
        MasterKey = masterKey;
        KmsKeyName = kmsKeyName;
    }

    public byte[]? MasterKey { get; }

    public string? KmsKeyName { get; }

    public static PersonalDataKeySettings From(IConfiguration configuration, IHostEnvironment environment)
    {
        var encoded = configuration[MasterKeyVariable];
        if (string.IsNullOrWhiteSpace(encoded))
            return new PersonalDataKeySettings(null, null);

        var masterKey = Decode(encoded.Trim());
        var kmsKeyName = configuration[KmsKeyVariable];
        if (!string.IsNullOrWhiteSpace(kmsKeyName))
            return new PersonalDataKeySettings(masterKey, kmsKeyName.Trim());

        if (environment.IsProduction())
            throw new InvalidOperationException(
                $"{MasterKeyVariable} is set without {KmsKeyVariable}: in Production the master key is only accepted sealed by Cloud KMS.");
        if (masterKey.Length != PersonalDataKeys.KeyLength)
            throw new InvalidOperationException(
                $"Without {KmsKeyVariable}, {MasterKeyVariable} must be {PersonalDataKeys.KeyLength} random bytes encoded in base64 (openssl rand -base64 {PersonalDataKeys.KeyLength}).");
        return new PersonalDataKeySettings(masterKey, null);
    }

    private static byte[] Decode(string encoded)
    {
        try
        {
            return Convert.FromBase64String(encoded);
        }
        catch (FormatException)
        {
            throw new InvalidOperationException($"{MasterKeyVariable} is not valid base64.");
        }
    }
}
