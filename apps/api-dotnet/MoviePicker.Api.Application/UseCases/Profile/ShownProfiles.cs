using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Profile;

public sealed class ShownProfiles
{
    private readonly IUserRepository _users;
    private readonly IAdminDirectory _admins;

    public ShownProfiles(IUserRepository users, IAdminDirectory admins)
    {
        _users = users;
        _admins = admins;
    }

    public async Task<User> RequireAsync(string? handle, string? viewerId, CancellationToken ct = default)
    {
        var user = await PublicProfileGuard.RequirePublicUserAsync(_users, handle, ct);
        return user.IsProfileShown || _admins.IsAdmin(viewerId) ? user : throw Errors.ProfileNotFound();
    }
}
