using System.Security.Cryptography;
using System.Text;
using System.Xml.Linq;
using Microsoft.AspNetCore.DataProtection.XmlEncryption;
using Microsoft.Extensions.DependencyInjection;

namespace MoviePicker.Api.Infrastructure.Security;

public sealed class AesGcmXmlDecryptor : IXmlDecryptor
{
    private readonly DataProtectionKeyEncryptionKey? _encryptionKey;

    public AesGcmXmlDecryptor(IServiceProvider services)
    {
        _encryptionKey = services.GetService<DataProtectionKeyEncryptionKey>();
    }

    public XElement Decrypt(XElement encryptedElement)
    {
        ArgumentNullException.ThrowIfNull(encryptedElement);
        var key = _encryptionKey?.RequireKey()
            ?? throw new InvalidOperationException(
                $"The Data Protection key ring holds sealed keys but {DataProtectionKeyEncryptionKey.ConfigurationKey} is not registered.");
        var nonce = Part(encryptedElement, AesGcmXmlEncryptor.NonceElementName);
        var tag = Part(encryptedElement, AesGcmXmlEncryptor.TagElementName);
        var ciphertext = Part(encryptedElement, AesGcmXmlEncryptor.CiphertextElementName);
        var plaintext = new byte[ciphertext.Length];

        try
        {
            using (var aes = new AesGcm(key, tag.Length))
                aes.Decrypt(nonce, ciphertext, tag, plaintext, AesGcmXmlEncryptor.AssociatedData);
            return XElement.Parse(Encoding.UTF8.GetString(plaintext));
        }
        finally
        {
            CryptographicOperations.ZeroMemory(plaintext);
        }
    }

    private static byte[] Part(XElement sealedElement, string name) =>
        Convert.FromBase64String((string?)sealedElement.Element(name)
            ?? throw new CryptographicException($"Sealed Data Protection key without its {name}."));
}
