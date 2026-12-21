using MoviePicker.Api.Application.UseCases.GuestAccess;

namespace MoviePicker.Api.Application.UseCases.Admin;

public static class AdminAccountLastSeen
{
    public static DateTimeOffset? GuestVisitOf(DateTimeOffset? guestExpiresAt) => guestExpiresAt - GuestAccount.Retention;

    public static DateTimeOffset? Latest(DateTimeOffset? bySession, DateTimeOffset? byDevice, DateTimeOffset? guestExpiresAt) =>
        new[] { bySession, byDevice, GuestVisitOf(guestExpiresAt) }.Max();
}
