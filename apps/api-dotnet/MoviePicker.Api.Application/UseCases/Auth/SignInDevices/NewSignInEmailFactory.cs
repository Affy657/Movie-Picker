using System.Globalization;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain;

namespace MoviePicker.Api.Application.UseCases.Auth.SignInDevices;

public sealed record NewSignIn(UserAgentDevice Device, string? Method, DateTimeOffset At);

public static class NewSignInEmailFactory
{
    public const string Tag = "new-sign-in";

    public static EmailMessage Build(string toEmail, NewSignIn signIn, CatalogLanguage language, Uri site)
    {
        var siteUrl = site.GetLeftPart(UriPartial.Authority);
        var device = EmailFacts.DeviceName(signIn.Device, language);
        var date = EmailFacts.DateAndTime(signIn.At, language);
        var email = language == CatalogLanguage.English
            ? ServerCopy.English.NewSignInAlert.Compose(device, date, MethodInEnglish(signIn.Method), siteUrl)
            : ServerCopy.NewSignInEmail.Compose(device, date, MethodInFrench(signIn.Method), siteUrl);
        return email.To(toEmail, Tag);
    }

    private static string? MethodInFrench(string? method) => method switch
    {
        SignInMethods.Password => ServerCopy.NewSignInEmail.EmailMethod,
        SignInMethods.Google => ServerCopy.NewSignInEmail.GoogleMethod,
        SignInMethods.GitHub => ServerCopy.NewSignInEmail.GitHubMethod,
        SignInMethods.Passkey => ServerCopy.NewSignInEmail.PasskeyMethod,
        _ => null
    };

    private static string? MethodInEnglish(string? method) => method switch
    {
        SignInMethods.Password => ServerCopy.English.NewSignInAlert.EmailMethod,
        SignInMethods.Google => ServerCopy.English.NewSignInAlert.GoogleMethod,
        SignInMethods.GitHub => ServerCopy.English.NewSignInAlert.GitHubMethod,
        SignInMethods.Passkey => ServerCopy.English.NewSignInAlert.PasskeyMethod,
        _ => null
    };
}
