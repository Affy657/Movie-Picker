using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Auth;

public static class SuspendedAccounts
{
    public static User RefuseSignIn(User user) => user.Suspension is null ? user : throw Errors.AccountSuspended();
}
