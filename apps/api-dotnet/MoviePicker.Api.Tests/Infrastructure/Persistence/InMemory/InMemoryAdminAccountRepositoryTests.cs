using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.InMemory;

public sealed class InMemoryAdminAccountRepositoryTests : AdminAccountRepositoryContract
{
    private readonly InMemoryAdminAccountRepository _accounts = new();

    protected override IAdminAccountRepository Accounts => _accounts;

    protected override Task SeedAsync(AdminAccountSeed seed)
    {
        _accounts.Add(seed.User, seed.SessionSeenAt, seed.DeviceSeenAt, seed.GuestEventTitle);
        return Task.CompletedTask;
    }
}
