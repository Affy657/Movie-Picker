using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using MoviePicker.Api.Tests.Logging;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Admin;

public sealed class RecordAdminConsoleDenialHandlerTests
{
    private const string Admin = "65f0c0ffee0000000000a001";

    private readonly InMemoryAdminAuditRepository _audit = new();

    private RecordAdminConsoleDenialHandler Handler() =>
        new(new AdminAuditJournal(
            _audit,
            new RecordingUnitOfWork(),
            new MovableClock(new DateTimeOffset(2026, 12, 21, 18, 0, 0, TimeSpan.Zero)),
            new CapturingLogger<AdminAuditJournal>()));

    [Theory]
    [InlineData("email", "email")]
    [InlineData("google", "google")]
    [InlineData(null, "unknown")]
    public async Task HandleAsync_JournalsTheDenialWithTheMethodThatOpenedTheSession(string? method, string expectedReason)
    {
        await Handler().HandleAsync(Admin, method);

        var entry = Assert.Single(await _audit.ListOldestFirstAsync());
        Assert.Equal(AdminAction.ConsoleAccessDenied, entry.Action);
        Assert.Equal(Admin, entry.ActorUserId);
        Assert.Null(entry.TargetUserId);
        Assert.Equal(expectedReason, entry.Reason);
    }
}
