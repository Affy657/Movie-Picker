namespace MoviePicker.Api.Infrastructure.Web;

public static class AuthConstants
{
    public const string CookieName = "__session";
    public const string LegacyCookieName = "moviepicker_auth";
    public const string ExternalCookieScheme = "ExternalOAuth";
    public const string ExternalCookieName = "moviepicker_oauth_external";
    public const string TwoFactorChallengeCookieName = "moviepicker_two_factor";
    public const string AssistantRequestCookieName = "moviepicker_assistant_request";

    public static readonly TimeSpan SessionLifetime = TimeSpan.FromDays(30);
    public static readonly TimeSpan ExternalCookieLifetime = TimeSpan.FromMinutes(10);
}
