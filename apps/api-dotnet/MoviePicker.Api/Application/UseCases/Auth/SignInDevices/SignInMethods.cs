using MoviePicker.Api.Domain;

namespace MoviePicker.Api.Application.UseCases.Auth.SignInDevices;

public static class SignInMethods
{
    public const string Password = UsageCount.FormMethod;
    public const string Google = "google";
    public const string GitHub = "github";
    public const string Passkey = UsageCount.PasskeyMethod;
}
