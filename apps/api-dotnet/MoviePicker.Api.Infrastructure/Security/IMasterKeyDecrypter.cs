namespace MoviePicker.Api.Infrastructure.Security;

public interface IMasterKeyDecrypter
{
    Task<byte[]> DecryptAsync(string keyName, byte[] ciphertext, CancellationToken ct = default);
}
