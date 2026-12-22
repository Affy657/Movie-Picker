using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.SignInDevices;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Auth.PasswordReset;

public static class PasswordResetEmailFactory
{
    private const string Tag = "password-reset";

    public static EmailMessage Build(User user, bool keepsPasskeys, Uri resetUrl, string? locale)
    {
        var url = resetUrl.AbsoluteUri;
        var siteUrl = resetUrl.GetLeftPart(UriPartial.Authority);
        var losesPasskeys = !keepsPasskeys && user.Passkeys.Count > 0;
        var email = EmailLocales.IsEnglish(locale)
            ? ServerCopy.English.ResetEmail.Compose(user.Handle, RemovedInEnglish(ProvidersOf(user, " or "), losesPasskeys), url, siteUrl)
            : ServerCopy.PasswordResetEmail.Compose(user.Handle, RemovedInFrench(ProvidersOf(user, " ou "), losesPasskeys), url, siteUrl);
        return email.To(user.Email, Tag);
    }

    private static string? RemovedInFrench(string? providers, bool passkeys) => (providers, passkeys) switch
    {
        ({ } names, true) => ServerCopy.PasswordResetEmail.ProviderAndPasskeysRemoved(names),
        ({ } names, false) => ServerCopy.PasswordResetEmail.ProviderRemoved(names),
        (null, true) => ServerCopy.PasswordResetEmail.PasskeysRemoved,
        _ => null
    };

    private static string? RemovedInEnglish(string? providers, bool passkeys) => (providers, passkeys) switch
    {
        ({ } names, true) => ServerCopy.English.ResetEmail.ProviderAndPasskeysRemoved(names),
        ({ } names, false) => ServerCopy.English.ResetEmail.ProviderRemoved(names),
        (null, true) => ServerCopy.English.ResetEmail.PasskeysRemoved,
        _ => null
    };

    private static string? ProvidersOf(User user, string or)
    {
        var names = user.Identities.Select(identity => NameOf(identity.Provider)).Distinct().ToArray();
        return names.Length == 0 ? null : string.Join(or, names);
    }

    private static string NameOf(string provider) => provider switch
    {
        SignInMethods.Google => "Google",
        SignInMethods.GitHub => "GitHub",
        _ => provider
    };
}
