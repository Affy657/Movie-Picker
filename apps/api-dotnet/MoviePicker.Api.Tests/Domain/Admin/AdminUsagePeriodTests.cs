using MoviePicker.Api.Domain.Admin;
using Xunit;

namespace MoviePicker.Api.Tests.Domain.Admin;

public sealed class AdminUsagePeriodTests
{
    [Fact]
    public void LastDays_InWinter_CoversWholeParisDaysEndingToday()
    {
        var period = AdminUsagePeriod.LastDays(30, new DateTimeOffset(2026, 12, 21, 23, 30, 0, TimeSpan.Zero));

        Assert.Equal(new DateOnly(2026, 11, 23), period.Since);
        Assert.Equal(new DateOnly(2026, 12, 22), period.Until);
        Assert.Equal(new DateTimeOffset(2026, 11, 22, 23, 0, 0, TimeSpan.Zero), period.From);
        Assert.Equal(new DateTimeOffset(2026, 12, 22, 23, 0, 0, TimeSpan.Zero), period.To);
    }

    [Fact]
    public void LastDays_AcrossTheSummerTimeChange_StartsAtParisMidnight()
    {
        var period = AdminUsagePeriod.LastDays(1, new DateTimeOffset(2026, 7, 14, 12, 0, 0, TimeSpan.Zero));

        Assert.Equal(period.Since, period.Until);
        Assert.Equal(new DateTimeOffset(2026, 7, 13, 22, 0, 0, TimeSpan.Zero), period.From);
        Assert.Equal(new DateTimeOffset(2026, 7, 14, 22, 0, 0, TimeSpan.Zero), period.To);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(91)]
    public void LastDays_OutsideTheAllowedSpan_IsRefused(int days)
    {
        Assert.Throws<ArgumentOutOfRangeException>(() => AdminUsagePeriod.LastDays(days, DateTimeOffset.UnixEpoch));
    }
}
