using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application.UseCases.Auth.EmailVerification;

public static class EmailVerificationEmailFactory
{
    public const string Tag = "email-verification";
    public const string NewAddressTag = "email-change";

    public static EmailMessage Build(string toEmail, Uri confirmationUrl, string? locale)
    {
        var url = confirmationUrl.AbsoluteUri;
        var siteUrl = confirmationUrl.GetLeftPart(UriPartial.Authority);
        var email = EmailLocales.IsEnglish(locale)
            ? ServerCopy.English.VerificationEmail.Compose(url, siteUrl)
            : ServerCopy.EmailVerificationEmail.Compose(url, siteUrl);
        return email.To(toEmail, Tag);
    }

    public static EmailMessage BuildForEarlyMember(string toEmail, string handle, Uri confirmationUrl) =>
        ServerCopy.EmailVerificationEmail
            .ComposeForEarlyMember(handle, confirmationUrl.AbsoluteUri, confirmationUrl.GetLeftPart(UriPartial.Authority))
            .To(toEmail, Tag);

    public static EmailMessage BuildForNewAddress(string toEmail, string handle, Uri confirmationUrl, string? locale)
    {
        var url = confirmationUrl.AbsoluteUri;
        var siteUrl = confirmationUrl.GetLeftPart(UriPartial.Authority);
        var email = EmailLocales.IsEnglish(locale)
            ? ServerCopy.English.AddressChange.Confirm(handle, url, siteUrl)
            : ServerCopy.AddressChangeEmail.Confirm(handle, url, siteUrl);
        return email.To(toEmail, NewAddressTag);
    }
}
