using Microsoft.Extensions.DependencyInjection;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Admin;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class AdminAuditJournalConcurrencyTests : IClassFixture<MoviePickerApplicationFactory>
{
    private const int ConcurrentAppends = 12;

    private readonly MoviePickerApplicationFactory _factory;

    public AdminAuditJournalConcurrencyTests(MoviePickerApplicationFactory factory)
    {
        _factory = factory;
        _ = _factory.CreateClient();
    }

    private async Task RecordAsync(int index)
    {
        using var scope = _factory.Services.CreateScope();
        var journal = scope.ServiceProvider.GetRequiredService<IAdminAuditJournal>();
        await journal.RecordAsync(
            new AdminAuditRecord($"65f0c0ffee0000000000a{index:000}", AdminAction.ConsoleAccessDenied, Reason: "email"),
            _ => Task.CompletedTask);
    }

    [Fact]
    public async Task ConcurrentAppends_FormOneUnbrokenChain()
    {
        await Task.WhenAll(Enumerable.Range(0, ConcurrentAppends).Select(RecordAsync));

        using var scope = _factory.Services.CreateScope();
        var repository = scope.ServiceProvider.GetRequiredService<IAdminAuditRepository>();
        var entries = await repository.StreamOldestFirstAsync(long.MaxValue).ToListAsync();
        var head = await repository.GetHeadAsync();

        Assert.Equal(Enumerable.Range(1, ConcurrentAppends).Select(seq => (long)seq), entries.Select(entry => entry.Seq));
        Assert.True(AdminAuditChain.Verify(entries, head, entries[^1].At).IsIntact);
    }
}
