using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Auth.SecurityAlerts;

public static class SecurityAlertEmailFactory
{
    public const string AddressChangedTag = "email-changed";

    public static string TagOf(SecurityAlert alert) => alert switch
    {
        SecurityAlert.PasswordChanged => "password-changed",
        SecurityAlert.PasskeyAdded => "passkey-added",
        SecurityAlert.PasskeyRemoved => "passkey-removed",
        SecurityAlert.TwoFactorDisabled => "two-factor-disabled",
        _ => throw new ArgumentOutOfRangeException(nameof(alert), alert, "Unknown security alert")
    };

    public static EmailMessage Build(
        User user, SecurityAlert alert, Passkey? passkey, RequestOrigin origin, DateTimeOffset at, Uri site)
    {
        var siteUrl = site.GetLeftPart(UriPartial.Authority);
        var facts = FactsOf(passkey, origin, at);
        var email = origin.Language == CatalogLanguage.English
            ? InEnglish(alert, user.Handle, facts, siteUrl)
            : InFrench(alert, user.Handle, facts, siteUrl);
        return email.To(user.Email, TagOf(alert));
    }

    public static EmailMessage BuildAddressChanged(
        User formerly, string newAddress, string contact, CatalogLanguage language, Uri site)
    {
        var siteUrl = site.GetLeftPart(UriPartial.Authority);
        var masked = EmailMasking.Mask(newAddress).Replace('*', '•');
        var email = language == CatalogLanguage.English
            ? ServerCopy.English.AddressChange.Done(formerly.Handle, masked, contact, siteUrl)
            : ServerCopy.AddressChangeEmail.Done(formerly.Handle, masked, contact, siteUrl);
        return email.To(formerly.Email, AddressChangedTag);
    }

    private static EmailFact[] FactsOf(Passkey? passkey, RequestOrigin origin, DateTimeOffset at)
    {
        var date = EmailFacts.DateAndTime(at, origin.Language);
        var subject = passkey is null
            ? EmailFacts.DeviceName(UserAgentDevice.Parse(origin.UserAgent), origin.Language)
            : PasskeyNames.Of(passkey, origin.Language);
        if (origin.Language == CatalogLanguage.English)
        {
            var englishCaption = passkey is null ? ServerCopy.English.SecurityAlert.Device : ServerCopy.English.SecurityAlert.Passkey;
            return [new EmailFact(englishCaption, subject), new EmailFact(ServerCopy.English.SecurityAlert.Date, date)];
        }

        var frenchCaption = passkey is null ? ServerCopy.SecurityEmail.Device : ServerCopy.SecurityEmail.Passkey;
        return [new EmailFact(frenchCaption, subject), new EmailFact(ServerCopy.SecurityEmail.Date, date)];
    }

    private static BrandedEmail InFrench(SecurityAlert alert, string handle, EmailFact[] facts, string siteUrl) => alert switch
    {
        SecurityAlert.PasswordChanged => ServerCopy.SecurityEmail.PasswordChanged(handle, facts, siteUrl),
        SecurityAlert.PasskeyAdded => ServerCopy.SecurityEmail.PasskeyAdded(handle, facts, siteUrl),
        SecurityAlert.PasskeyRemoved => ServerCopy.SecurityEmail.PasskeyRemoved(handle, facts, siteUrl),
        _ => ServerCopy.SecurityEmail.TwoFactorDisabled(handle, facts, siteUrl)
    };

    private static BrandedEmail InEnglish(SecurityAlert alert, string handle, EmailFact[] facts, string siteUrl) => alert switch
    {
        SecurityAlert.PasswordChanged => ServerCopy.English.SecurityAlert.PasswordChanged(handle, facts, siteUrl),
        SecurityAlert.PasskeyAdded => ServerCopy.English.SecurityAlert.PasskeyAdded(handle, facts, siteUrl),
        SecurityAlert.PasskeyRemoved => ServerCopy.English.SecurityAlert.PasskeyRemoved(handle, facts, siteUrl),
        _ => ServerCopy.English.SecurityAlert.TwoFactorDisabled(handle, facts, siteUrl)
    };
}
