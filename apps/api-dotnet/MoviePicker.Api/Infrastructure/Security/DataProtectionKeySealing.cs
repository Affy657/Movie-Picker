using System.Xml.Linq;
using Microsoft.AspNetCore.DataProtection.XmlEncryption;

namespace MoviePicker.Api.Infrastructure.Security;

public static class DataProtectionKeySealing
{
    private const string DataProtectionNamespace = "http://schemas.asp.net/2015/03/dataProtection";

    private static readonly XName RequiresEncryption = XName.Get("requiresEncryption", DataProtectionNamespace);
    private static readonly XName EncryptedSecret = XName.Get("encryptedSecret", DataProtectionNamespace);
    private static readonly XName DecryptorType = "decryptorType";

    public static XElement? Seal(XElement key, IXmlEncryptor encryptor)
    {
        ArgumentNullException.ThrowIfNull(key);
        ArgumentNullException.ThrowIfNull(encryptor);
        var copy = new XElement(key);
        var plainSecrets = copy.Descendants()
            .Where(element => string.Equals((string?)element.Attribute(RequiresEncryption), "true", StringComparison.OrdinalIgnoreCase))
            .Where(element => !element.Ancestors().Any(ancestor => ancestor.Attribute(RequiresEncryption) is not null))
            .ToList();
        if (plainSecrets.Count == 0)
            return null;

        foreach (var secret in plainSecrets)
        {
            var sealedSecret = encryptor.Encrypt(new XElement(secret));
            secret.ReplaceWith(new XElement(EncryptedSecret,
                new XAttribute(DecryptorType, sealedSecret.DecryptorType.AssemblyQualifiedName!),
                sealedSecret.EncryptedElement));
        }
        return copy;
    }
}
