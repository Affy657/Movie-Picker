using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.InMemory;

public sealed class InMemoryPopcornScoreTests : PopcornScoreContract
{
    protected override IUserRepository Users { get; } = new InMemoryUserRepository();
}
