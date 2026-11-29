using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Domain;

public sealed class AvailabilityPollTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 1, 12, 0, 0, TimeSpan.Zero);

    private static AvailabilityPoll Poll(string author = "lea", params AvailabilityAnswer[] answers) => new()
    {
        Id = "poll-1",
        AuthorUserId = author,
        Slots =
        [
            new AvailabilitySlot("s1", "2026-12-05", "20:30", null),
            new AvailabilitySlot("s2", "2026-12-06", "18:00", "chez Léa"),
        ],
        Answers = answers,
        CreatedAt = Now,
        ClosesAt = new DateTimeOffset(2026, 12, 6, 17, 0, 0, TimeSpan.Zero)
    };

    private static FriendGroup Group(AvailabilityPoll? poll, params string[] members) => new()
    {
        Id = "group-1",
        OwnerId = "owner",
        Name = "Les jeudis ciné",
        Members = [.. members.Select(member => new FriendGroupMember(member, Now))],
        AvailabilityPoll = poll
    };

    [Fact]
    public void Limits_AreThoseOfTheProduct()
    {
        Assert.Equal(2, AvailabilityPoll.MinSlots);
        Assert.Equal(6, AvailabilityPoll.MaxSlots);
        Assert.Equal(60, AvailabilityPoll.MaxTitleLength);
        Assert.Equal(60, AvailabilityPoll.MaxNoteLength);
    }

    [Fact]
    public void APoll_StaysOpenUntilItsLastSlotStarts()
    {
        var poll = Poll();

        Assert.True(poll.IsOpen(poll.ClosesAt.AddMinutes(-1)));
        Assert.False(poll.IsOpen(poll.ClosesAt));
    }

    [Fact]
    public void ClosingTime_IsTheStartOfTheLatestSlot_InParis()
    {
        var closesAt = AvailabilityPoll.ClosingTimeOf(
        [
            new AvailabilitySlot("s1", "2026-12-06", "18:00", null),
            new AvailabilitySlot("s2", "2026-12-05", "20:30", null),
        ]);

        Assert.Equal(new DateTimeOffset(2026, 12, 6, 17, 0, 0, TimeSpan.Zero), closesAt);
    }

    [Fact]
    public void ASlot_HasStartedOnceItsParisStartIsReached()
    {
        var slot = new AvailabilitySlot("s1", "2026-12-05", "20:30", null);
        var start = new DateTimeOffset(2026, 12, 5, 19, 30, 0, TimeSpan.Zero);

        Assert.False(AvailabilityPoll.HasStarted(slot, start.AddSeconds(-1)));
        Assert.True(AvailabilityPoll.HasStarted(slot, start));
    }

    [Fact]
    public void OpenPoll_IsNoneOnceTheLastSlotStarted()
    {
        var poll = Poll();
        var group = Group(poll, "lea");

        Assert.Same(poll, group.OpenPoll(Now));
        Assert.Null(group.OpenPoll(poll.ClosesAt));
        Assert.Null(Group(null, "lea").OpenPoll(Now));
    }

    [Fact]
    public void TheAuthor_DecidesThePoll_WhileInTheGroup_ThenTheOwnerDoes()
    {
        var poll = Poll(author: "lea");

        var withAuthor = Group(poll, "lea", "sam");
        Assert.True(withAuthor.DecidesPoll(poll, "lea"));
        Assert.False(withAuthor.DecidesPoll(poll, "owner"));
        Assert.False(withAuthor.DecidesPoll(poll, "sam"));

        var authorGone = Group(poll, "sam");
        Assert.True(authorGone.DecidesPoll(poll, "owner"));
        Assert.False(authorGone.DecidesPoll(poll, "lea"));
        Assert.False(authorGone.DecidesPoll(poll, "sam"));
    }

    [Fact]
    public void AnswersThatCount_AreThoseOfTheCurrentMembersOnly()
    {
        var poll = Poll(
            "lea",
            new AvailabilityAnswer("lea", "s1", AvailabilityChoice.Available),
            new AvailabilityAnswer("owner", "s1", AvailabilityChoice.Maybe),
            new AvailabilityAnswer("gone", "s1", AvailabilityChoice.Available));

        var answers = Group(poll, "lea").AnswersOf(poll);

        Assert.Equal(["lea", "owner"], answers.Select(answer => answer.UserId).Order(StringComparer.Ordinal));
    }
}
