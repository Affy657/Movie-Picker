using MoviePicker.Api.Domain.ServiceStatus;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class ServiceObjectiveBudgetTests
{
    private const double Goal = 0.99;

    private static ServiceObjectiveDay Day(long requests, long failed) => new(requests, requests - failed);

    [Fact]
    public void Report_WithoutAnyRequest_HasNothingToSay()
    {
        Assert.Null(ServiceObjectiveBudget.Report(Goal, [Day(0, 0), Day(0, 0)]));
    }

    [Fact]
    public void Report_MeasuresTheShareOfGoodRequestsOverTheWholeWindow()
    {
        var report = ServiceObjectiveBudget.Report(Goal, [Day(1000, 2), Day(1000, 0)]);

        Assert.NotNull(report);
        Assert.Equal(0.999, report.Measured, 6);
    }

    [Fact]
    public void Report_SpendsTheBudgetDayAfterDay()
    {
        var report = ServiceObjectiveBudget.Report(Goal, [Day(1000, 0), Day(1000, 5), Day(1000, 0), Day(1000, 10)]);

        Assert.NotNull(report);
        Assert.Equal(1 - 15 / 40.0, report.BudgetRemaining, 6);
        Assert.Equal([1.0, 1 - 5 / 40.0, 1 - 5 / 40.0, 1 - 15 / 40.0], report.BudgetRemainingByDay.Select(v => Math.Round(v!.Value, 6)));
    }

    [Fact]
    public void Report_NeverGoesBelowAnEmptyBudget()
    {
        var report = ServiceObjectiveBudget.Report(Goal, [Day(100, 3), Day(100, 50)]);

        Assert.NotNull(report);
        Assert.Equal(0, report.BudgetRemaining);
        Assert.Equal(0, report.BudgetRemainingByDay[^1]);
        Assert.Equal(0, report.BudgetRemainingByDay[0]);
    }

    [Fact]
    public void Report_LeavesTheDaysBeforeTheFirstMeasureBlank()
    {
        var report = ServiceObjectiveBudget.Report(Goal, [Day(0, 0), Day(0, 0), Day(500, 1), Day(0, 0)]);

        Assert.NotNull(report);
        Assert.Null(report.BudgetRemainingByDay[0]);
        Assert.Null(report.BudgetRemainingByDay[1]);
        Assert.Equal(0.8, report.BudgetRemainingByDay[2]!.Value, 6);
        Assert.Equal(0.8, report.BudgetRemainingByDay[3]!.Value, 6);
    }

    [Fact]
    public void Report_CountsMoreGoodThanTotalAsAllGood()
    {
        var report = ServiceObjectiveBudget.Report(Goal, [new ServiceObjectiveDay(100, 120)]);

        Assert.NotNull(report);
        Assert.Equal(1, report.Measured);
        Assert.Equal(1, report.BudgetRemaining);
    }
}
