using System.Security.Cryptography;
using System.Text;
using System.Xml.Linq;
using Microsoft.AspNetCore.DataProtection.XmlEncryption;

namespace MoviePicker.Api.Infrastructure.Security;

public sealed class AesGcmXmlEncryptor : IXmlEncryptor
{
    internal const string SealedElementName = "aesGcmSealedSecret";
    internal const string NonceElementName = "nonce";
    internal const string TagElementName = "tag";
    internal const string CiphertextElementName = "ciphertext";
    internal static ReadOnlySpan<byte> AssociatedData => "MoviePicker.DataProtectionKey.v1"u8;

    private readonly byte[] _key;

    public AesGcmXmlEncryptor(byte[] key)
    {
        _key = key;
    }

    public EncryptedXmlInfo Encrypt(XElement plaintextElement)
    {
        ArgumentNullException.ThrowIfNull(plaintextElement);
        var plaintext = Encoding.UTF8.GetBytes(plaintextElement.ToString(SaveOptions.DisableFormatting));
        var nonce = RandomNumberGenerator.GetBytes(AesGcm.NonceByteSizes.MaxSize);
        var tag = new byte[AesGcm.TagByteSizes.MaxSize];
        var ciphertext = new byte[plaintext.Length];

        using (var aes = new AesGcm(_key, tag.Length))
            aes.Encrypt(nonce, plaintext, ciphertext, tag, AssociatedData);
        CryptographicOperations.ZeroMemory(plaintext);

        var sealedElement = new XElement(SealedElementName,
            new XElement(NonceElementName, Convert.ToBase64String(nonce)),
            new XElement(TagElementName, Convert.ToBase64String(tag)),
            new XElement(CiphertextElementName, Convert.ToBase64String(ciphertext)));
        return new EncryptedXmlInfo(sealedElement, typeof(AesGcmXmlDecryptor));
    }
}
