using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.GuestAccess;

public interface IResumeGuestHandler
{
    Task<User> HandleAsync(string? returnToken, CancellationToken ct = default);
}

public sealed class ResumeGuestHandler : IResumeGuestHandler
{
    private readonly IUserRepository _users;
    private readonly TimeProvider _clock;

    public ResumeGuestHandler(IUserRepository users, TimeProvider clock)
    {
        _users = users;
        _clock = clock;
    }

    public async Task<User> HandleAsync(string? returnToken, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(returnToken))
            throw Errors.GuestLinkInvalid();

        var guest = await _users.GetGuestByReturnTokenHashAsync(GuestAccount.HashReturnToken(returnToken.Trim()), ct)
            ?? throw Errors.GuestLinkInvalid();
        await _users.ExtendGuestAsync(guest.Id, _clock.GetUtcNow().Add(GuestAccount.Retention), ct);
        return guest;
    }
}
