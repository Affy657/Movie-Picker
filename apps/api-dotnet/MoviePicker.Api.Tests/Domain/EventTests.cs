using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class EventTests
{
    private static Event WithSchedule(string date, string time, string? winnerMovieId = null) => new()
    {
        Date = date,
        Time = time,
        Winners = winnerMovieId is null ? [] : [Winner(winnerMovieId)]
    };

    private static EventWinner Winner(string movieId) => new()
    {
        MovieId = movieId,
        Method = WinnerPickMethod.Wheel,
        PickedAt = new DateTimeOffset(2026, 6, 30, 20, 0, 0, TimeSpan.Zero)
    };

    [Fact]
    public void Lifecycle_ClosedAtSet_AlwaysFinished()
    {
        var evt = new Event { ClosedAt = new DateTimeOffset(2000, 1, 1, 0, 0, 0, TimeSpan.Zero) };
        var now = new DateTimeOffset(2026, 6, 30, 12, 0, 0, TimeSpan.Zero);

        Assert.Equal(EventLifecycle.Finished, evt.Lifecycle(now));
        Assert.True(evt.IsFinished(now));
    }

    [Fact]
    public void Lifecycle_UnparseableDate_Upcoming()
    {
        var evt = new Event { Date = string.Empty, Time = string.Empty };
        var now = new DateTimeOffset(2026, 6, 30, 12, 0, 0, TimeSpan.Zero);

        Assert.Equal(EventLifecycle.Upcoming, evt.Lifecycle(now));
        Assert.False(evt.IsFinished(now));
    }

    [Theory]
    [InlineData("9999-12-31", "20:00")]
    [InlineData("9999-12-25", "23:30")]
    public void Lifecycle_DateAtTheEdgeOfTheCalendar_IsUpcomingInsteadOfThrowing(string date, string time)
    {
        var evt = WithSchedule(date, time);
        var now = new DateTimeOffset(2026, 6, 30, 12, 0, 0, TimeSpan.Zero);

        Assert.Equal(EventLifecycle.Upcoming, evt.Lifecycle(now));
    }

    [Theory]
    [InlineData(17, 59, false)]
    [InlineData(18, 0, true)]
    public void HasStarted_FromItsStartTimeInParis(int utcHour, int utcMinute, bool expected)
    {
        var evt = WithSchedule("2026-06-30", "20:00");

        Assert.Equal(expected, evt.HasStarted(new DateTimeOffset(2026, 6, 30, utcHour, utcMinute, 0, TimeSpan.Zero)));
    }

    [Fact]
    public void HasStarted_UnparseableDate_NeverStarts()
    {
        var evt = new Event { Date = string.Empty, Time = string.Empty };

        Assert.False(evt.HasStarted(DateTimeOffset.MaxValue));
    }

    [Fact]
    public void Lifecycle_BeforeStart_Upcoming()
    {
        var evt = WithSchedule("2026-06-30", "20:00");
        var now = new DateTimeOffset(2026, 6, 30, 10, 0, 0, TimeSpan.Zero);

        Assert.Equal(EventLifecycle.Upcoming, evt.Lifecycle(now));
    }

    [Fact]
    public void Lifecycle_AfterStart_BeforePendingDelay_Live()
    {
        var evt = WithSchedule("2026-06-30", "20:00");
        var summerStartUtc = new DateTimeOffset(2026, 6, 30, 18, 0, 0, TimeSpan.Zero);
        var now = summerStartUtc.AddHours(1);

        Assert.Equal(EventLifecycle.Live, evt.Lifecycle(now));
        Assert.False(evt.IsFinished(now));
    }

    [Fact]
    public void Lifecycle_AfterPendingDelay_NoWinner_Pending()
    {
        var evt = WithSchedule("2026-06-30", "20:00");
        var summerStartUtc = new DateTimeOffset(2026, 6, 30, 18, 0, 0, TimeSpan.Zero);
        var now = summerStartUtc + EventSchedule.PendingDelay;

        Assert.Equal(EventLifecycle.Pending, evt.Lifecycle(now));
        Assert.False(evt.IsFinished(now));
    }

    [Fact]
    public void Lifecycle_AfterPendingDelay_WithWinner_Finished()
    {
        var evt = WithSchedule("2026-06-30", "20:00", winnerMovieId: "m1");
        var now = new DateTimeOffset(2026, 6, 30, 20, 0, 0, TimeSpan.Zero);

        Assert.Equal(EventLifecycle.Finished, evt.Lifecycle(now));
        Assert.True(evt.IsFinished(now));
    }

    [Fact]
    public void Lifecycle_AfterPendingDelay_OneOfTwoWinnersDrawn_StaysPending()
    {
        var evt = TwoWinnerNight(Winner("m1"));
        var threeHoursIn = new DateTimeOffset(2026, 6, 30, 21, 0, 0, TimeSpan.Zero);

        Assert.Equal(EventLifecycle.Pending, evt.Lifecycle(threeHoursIn));
        Assert.False(evt.IsFinished(threeHoursIn));
    }

    [Fact]
    public void Lifecycle_AfterPendingDelay_EveryWinnerDrawn_Finished()
    {
        var evt = TwoWinnerNight(Winner("m1"), Winner("m2"));
        var threeHoursIn = new DateTimeOffset(2026, 6, 30, 21, 0, 0, TimeSpan.Zero);

        Assert.Equal(EventLifecycle.Finished, evt.Lifecycle(threeHoursIn));
    }

    [Fact]
    public void Lifecycle_PastAutoCloseDelay_OneOfTwoWinnersDrawn_FinishedByGuardRail()
    {
        var evt = TwoWinnerNight(Winner("m1"));
        var pendingAt = new DateTimeOffset(2026, 6, 30, 20, 0, 0, TimeSpan.Zero);

        Assert.Equal(EventLifecycle.Pending, evt.Lifecycle(pendingAt.AddDays(7).AddMinutes(-1)));
        Assert.Equal(EventLifecycle.Finished, evt.Lifecycle(pendingAt.AddDays(7)));
    }

    [Fact]
    public void Lifecycle_OneOfTwoWinnersDrawn_ClosedByTheHost_Finished()
    {
        var evt = TwoWinnerNight(Winner("m1")) with { ClosedAt = new DateTimeOffset(2026, 6, 30, 20, 30, 0, TimeSpan.Zero) };
        var threeHoursIn = new DateTimeOffset(2026, 6, 30, 21, 0, 0, TimeSpan.Zero);

        Assert.Equal(EventLifecycle.Finished, evt.Lifecycle(threeHoursIn));
    }

    private static Event TwoWinnerNight(params EventWinner[] winners) =>
        WithSchedule("2026-06-30", "20:00") with
        {
            Config = new EventConfig { WinnerCount = 2 },
            Winners = winners
        };

    [Fact]
    public void Lifecycle_WinnerChosenBeforePendingDelay_StaysLive()
    {
        var evt = WithSchedule("2026-06-30", "20:00", winnerMovieId: "m1");
        var now = new DateTimeOffset(2026, 6, 30, 19, 0, 0, TimeSpan.Zero);

        Assert.Equal(EventLifecycle.Live, evt.Lifecycle(now));
    }

    [Fact]
    public void Lifecycle_PastAutoCloseDelay_NoWinner_FinishedByGuardRail()
    {
        var evt = WithSchedule("2026-06-30", "20:00");
        var pendingAt = new DateTimeOffset(2026, 6, 30, 20, 0, 0, TimeSpan.Zero);
        var now = pendingAt.AddDays(7).AddMinutes(1);

        Assert.Equal(EventLifecycle.Finished, evt.Lifecycle(now));
    }

    [Fact]
    public void Lifecycle_JustBeforeAutoCloseDelay_NoWinner_StillPending()
    {
        var evt = WithSchedule("2026-06-30", "20:00");
        var pendingAt = new DateTimeOffset(2026, 6, 30, 20, 0, 0, TimeSpan.Zero);
        var now = pendingAt.AddDays(7).AddMinutes(-1);

        Assert.Equal(EventLifecycle.Pending, evt.Lifecycle(now));
    }

    [Fact]
    public void Lifecycle_ParisWinterOffset_IsOneHour()
    {
        var evt = WithSchedule("2026-01-15", "20:00");
        var winterStartUtc = new DateTimeOffset(2026, 1, 15, 19, 0, 0, TimeSpan.Zero);
        var justBefore = winterStartUtc.AddMinutes(-1);
        var justAfter = winterStartUtc;

        Assert.Equal(EventLifecycle.Upcoming, evt.Lifecycle(justBefore));
        Assert.Equal(EventLifecycle.Live, evt.Lifecycle(justAfter));
    }

    [Fact]
    public void IsRatingOpen_BeforeStart_WithWinner_False()
    {
        var evt = WithSchedule("2026-06-30", "20:00", winnerMovieId: "m1");
        var now = new DateTimeOffset(2026, 6, 30, 10, 0, 0, TimeSpan.Zero);

        Assert.False(evt.IsRatingOpen(now));
    }

    [Fact]
    public void IsRatingOpen_NightUnderway_WithWinner_True()
    {
        var evt = WithSchedule("2026-06-30", "20:00", winnerMovieId: "m1");
        var tenMinutesIn = new DateTimeOffset(2026, 6, 30, 18, 10, 0, TimeSpan.Zero);

        Assert.True(evt.IsRatingOpen(tenMinutesIn));
    }

    [Fact]
    public void IsRatingOpen_NightUnderway_NoWinner_False()
    {
        var evt = WithSchedule("2026-06-30", "20:00");
        var tenMinutesIn = new DateTimeOffset(2026, 6, 30, 18, 10, 0, TimeSpan.Zero);

        Assert.False(evt.IsRatingOpen(tenMinutesIn));
    }

    [Fact]
    public void IsRatingOpen_NightOver_WithWinner_True()
    {
        var evt = WithSchedule("2026-06-30", "20:00", winnerMovieId: "m1");
        var nextDay = new DateTimeOffset(2026, 7, 1, 10, 0, 0, TimeSpan.Zero);

        Assert.True(evt.IsRatingOpen(nextDay));
    }

    [Fact]
    public void IsRatingOpen_PendingWithADrawnWinner_True()
    {
        var evt = TwoWinnerNight(Winner("m1"));
        var threeHoursIn = new DateTimeOffset(2026, 6, 30, 21, 0, 0, TimeSpan.Zero);

        Assert.True(evt.IsRatingOpen(threeHoursIn));
    }

    [Fact]
    public void IsRatingOpen_PendingWithoutWinner_False()
    {
        var evt = TwoWinnerNight();
        var threeHoursIn = new DateTimeOffset(2026, 6, 30, 21, 0, 0, TimeSpan.Zero);

        Assert.False(evt.IsRatingOpen(threeHoursIn));
    }

    [Theory]
    [InlineData(19, false)]
    [InlineData(20, false)]
    [InlineData(21, true)]
    public void IsOver_OnceThePendingDelayHasPassed_WhateverIsLeftToDraw(int utcHour, bool expected)
    {
        var evt = TwoWinnerNight(Winner("m1"));
        var now = new DateTimeOffset(2026, 6, 30, utcHour, 0, 0, TimeSpan.Zero).AddMinutes(-1);

        Assert.Equal(expected, evt.IsOver(now));
    }

    [Fact]
    public void HasWinner_NoWinnerYet_False()
    {
        Assert.False(new Event().HasWinner);
    }

    [Fact]
    public void HasWinner_AtLeastOneWinner_True()
    {
        Assert.True(new Event { Winners = [Winner("m1")] }.HasWinner);
    }

    [Fact]
    public void TargetWinnerCount_NoConfig_IsOne()
    {
        Assert.Equal(1, new Event().TargetWinnerCount);
    }

    [Fact]
    public void TargetWinnerCount_ReadsTheConfiguredValue()
    {
        var evt = new Event { Config = new EventConfig { WinnerCount = 4 } };

        Assert.Equal(4, evt.TargetWinnerCount);
    }

    [Fact]
    public void TargetWinnerCount_ConfiguredBelowOne_FallsBackToOne()
    {
        var evt = new Event { Config = new EventConfig { WinnerCount = 0 } };

        Assert.Equal(1, evt.TargetWinnerCount);
    }

    [Fact]
    public void RemainingWinnerSlots_CountsWhatIsLeftToDraw()
    {
        var evt = new Event
        {
            Config = new EventConfig { WinnerCount = 3 },
            Winners = [Winner("m1")]
        };

        Assert.Equal(2, evt.RemainingWinnerSlots);
    }

    [Fact]
    public void RemainingWinnerSlots_MoreWinnersThanConfigured_IsZero()
    {
        var evt = new Event
        {
            Config = new EventConfig { WinnerCount = 1 },
            Winners = [Winner("m1"), Winner("m2")]
        };

        Assert.Equal(0, evt.RemainingWinnerSlots);
    }

    [Fact]
    public void GetWinnerMovieIds_KeepsTheDrawOrder()
    {
        var evt = new Event { Winners = [Winner("m1"), Winner("m2"), Winner("m3")] };

        Assert.Equal(["m1", "m2", "m3"], evt.GetWinnerMovieIds());
    }

    [Fact]
    public void WithCoHost_AddsTheAccountOnce()
    {
        var evt = new Event().WithCoHost("u1").WithCoHost("u1");

        Assert.Equal(["u1"], evt.CoHostUserIds);
        Assert.True(evt.IsCoHost("u1"));
    }

    [Fact]
    public void WithoutCoHost_RemovesOnlyThatAccount()
    {
        var evt = new Event { CoHostUserIds = ["u1", "u2"] }.WithoutCoHost("u1");

        Assert.Equal(["u2"], evt.CoHostUserIds);
        Assert.False(evt.IsCoHost("u1"));
    }

    [Fact]
    public void WithoutCoHost_UnknownAccount_KeepsTheSameNight()
    {
        var evt = new Event { CoHostUserIds = ["u1"] };

        Assert.Same(evt, evt.WithoutCoHost("u2"));
        Assert.Same(evt, evt.WithoutCoHost(null));
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    public void IsCoHost_NoAccount_False(string? userId)
    {
        Assert.False(new Event { CoHostUserIds = [""] }.IsCoHost(userId));
    }

    [Fact]
    public void ConcealsProposer_OpenNight_NeverConceals()
    {
        var evt = new Event { Config = new EventConfig { AnonymousProposals = false } };

        Assert.False(evt.ConcealsProposer("proposer", "viewer"));
        Assert.False(new Event().ConcealsProposer("proposer", viewerUserId: null));
    }

    [Fact]
    public void ConcealsProposer_AnonymousNight_ShowsTheProposerOnlyToThemselves()
    {
        var evt = new Event { Config = new EventConfig { AnonymousProposals = true } };

        Assert.False(evt.ConcealsProposer("proposer", "proposer"));
        Assert.True(evt.ConcealsProposer("proposer", "viewer"));
        Assert.True(evt.ConcealsProposer("proposer", viewerUserId: null));
        Assert.True(evt.ConcealsProposer(proposerUserId: null, viewerUserId: null));
    }

    [Fact]
    public void ConcealsProposer_AnonymousNightWithWinner_StillConceals()
    {
        var evt = new Event
        {
            Config = new EventConfig { AnonymousProposals = true },
            Winners = [Winner("m1")],
            ClosedAt = new DateTimeOffset(2026, 6, 30, 23, 0, 0, TimeSpan.Zero)
        };

        Assert.True(evt.ConcealsProposer("proposer", "viewer"));
    }

    private static readonly DateTimeOffset NightCreatedAt = new(2026, 11, 1, 18, 0, 0, TimeSpan.Zero);

    private static Event AnonymousNight() => new()
    {
        Config = new EventConfig { AnonymousProposals = true },
        CreatedAt = NightCreatedAt
    };

    private static Movie ProposedAt(int minutesAfterTheNight) => new()
    {
        Id = "m1",
        CreatedAt = NightCreatedAt.AddMinutes(minutesAfterTheNight),
        UpdatedAt = NightCreatedAt.AddMinutes(minutesAfterTheNight + 1)
    };

    [Fact]
    public void HideProposalTime_OpenNight_KeepsTheMovieTimes()
    {
        var movie = ProposedAt(42);

        var shown = new Event { CreatedAt = NightCreatedAt }.HideProposalTime(movie);

        Assert.Equal(movie, shown);
    }

    [Fact]
    public void HideProposalTime_AnonymousNight_DatesEveryMovieFromTheNightItself()
    {
        var shown = AnonymousNight().HideProposalTime(ProposedAt(42));

        Assert.Equal(NightCreatedAt, shown.CreatedAt);
        Assert.Equal(NightCreatedAt, shown.UpdatedAt);
    }

    private static readonly Movie[] StoredInProposalOrder =
    [
        new() { Id = "c3" },
        new() { Id = "a1" },
        new() { Id = "b2" }
    ];

    [Fact]
    public void InListOrder_OpenNight_KeepsTheProposalOrder()
    {
        var listed = new Event().InListOrder(StoredInProposalOrder);

        Assert.Equal(["c3", "a1", "b2"], listed.Select(m => m.Id));
    }

    [Fact]
    public void InListOrder_AnonymousNight_FollowsTheIdsWhichCarryNoTime()
    {
        var listed = AnonymousNight().InListOrder(StoredInProposalOrder);

        Assert.Equal(["a1", "b2", "c3"], listed.Select(m => m.Id));
    }

    [Theory]
    [InlineData("creator", true)]
    [InlineData("co-host", true)]
    [InlineData("guest", false)]
    [InlineData(null, false)]
    [InlineData("", false)]
    public void IsHostedBy_CreatorOrCoHostAccount(string? userId, bool expected)
    {
        var evt = new Event { CreatorUserId = "creator", CoHostUserIds = ["co-host"] };

        Assert.Equal(expected, evt.IsHostedBy(userId));
    }
}
