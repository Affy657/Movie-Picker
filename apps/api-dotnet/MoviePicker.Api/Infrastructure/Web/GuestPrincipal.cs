using System.Security.Claims;

namespace MoviePicker.Api.Infrastructure.Web;

public static class GuestPrincipal
{
    public const string ClaimType = "mp:guest";

    public static Claim Claim() => new(ClaimType, "1");

    public static bool IsGuest(ClaimsPrincipal? principal) => principal?.HasClaim(ClaimType, "1") == true;

    public static string? UserIdOf(ClaimsPrincipal? principal) =>
        IsGuest(principal) ? principal!.FindFirstValue(ClaimTypes.NameIdentifier) : null;
}
