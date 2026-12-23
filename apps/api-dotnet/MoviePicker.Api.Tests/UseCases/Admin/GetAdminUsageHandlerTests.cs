using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Admin;

public sealed class GetAdminUsageHandlerTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 21, 18, 0, 0, TimeSpan.Zero);

    private readonly InMemoryAdminUsageRepository _usage = new();

    private GetAdminUsageHandler Handler() => new(_usage, new MovableClock(Now));

    [Fact]
    public async Task HandleAsync_ReadsTheParisDaysOfThePeriod()
    {
        var report = await Handler().HandleAsync(7);

        Assert.Equal(AdminUsagePeriod.LastDays(7, Now), _usage.LastPeriod);
        Assert.Equal(new DateOnly(2026, 12, 15), report.Since);
        Assert.Equal(new DateOnly(2026, 12, 21), report.Until);
        Assert.Equal(7, report.Days);
    }

    [Fact]
    public async Task HandleAsync_GivesTheHeadlineFiguresAndTheFunnel()
    {
        _usage.Source = new AdminUsageSource
        {
            Counts =
            [
                new UsageCountTotal("event_link_opened", "visitor.open", 40),
                new UsageCountTotal("event_link_opened", "visitor.full", 2),
                new UsageCountTotal("event_joined", "new_account", 7)
            ],
            AccountsTotal = 120,
            AccountsCreated = 12,
            Members = new AdminUsageMembers(Active: 14, Created: 8),
            Previous = new AdminUsagePrevious(MembersCreated: 6, EventsCreated: 13, Arrivals: 20, Ratings: 31),
            EventsCreated = 9,
            EventsFinished = 5,
            Arrivals = 20,
            ArrivingPeople = 15,
            Ratings = 40,
            Raters = 6
        };

        var report = await Handler().HandleAsync(30);

        Assert.True(report.HasCounts);
        Assert.Equal((120L, 12L), (report.Accounts.Total, report.Accounts.CreatedInPeriod));
        Assert.Equal((14L, 8L, 6L), (report.Members.ActiveInPeriod, report.Members.CreatedInPeriod, report.Members.CreatedInPreviousPeriod));
        Assert.Equal((9L, 5L, 13L), (report.Events.CreatedInPeriod, report.Events.FinishedInPeriod, report.Events.CreatedInPreviousPeriod));
        Assert.Equal((20L, 15L, 20L), (report.Arrivals.Count, report.Arrivals.People, report.Arrivals.PreviousCount));
        Assert.Equal((40L, 6L, 31L), (report.Ratings.Count, report.Ratings.People, report.Ratings.PreviousCount));
        Assert.Equal(
            [("opened_by_visitor", "browser", 42L), ("opened_by_visitor_joinable", "browser", 40L), ("prompt_register", "browser", 0L), ("signed_up_from_event", "server", 0L), ("joined_new_account", "server", 7L)],
            report.Funnel.Select(step => (step.Step, step.Source, step.Value)));
    }

    [Fact]
    public async Task HandleAsync_WithoutAnyAnonymousCount_SaysSo()
    {
        var report = await Handler().HandleAsync(30);

        Assert.False(report.HasCounts);
        Assert.All(report.Funnel, step => Assert.Equal(0, step.Value));
    }
}
