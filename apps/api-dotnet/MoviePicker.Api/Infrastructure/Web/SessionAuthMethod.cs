using System.Security.Claims;
using MoviePicker.Api.Application.UseCases.Auth.SignInDevices;

namespace MoviePicker.Api.Infrastructure.Web;

public static class SessionAuthMethod
{
    public const string ClaimType = "mp:auth_method";

    public static Claim ClaimFor(string method) => new(ClaimType, method);

    public static string? MethodOf(ClaimsPrincipal? principal) =>
        principal?.FindFirst(ClaimType)?.Value is { Length: > 0 } method ? method : null;

    public static bool IsPasskey(ClaimsPrincipal? principal) =>
        string.Equals(MethodOf(principal), SignInMethods.Passkey, StringComparison.Ordinal);
}
