using MoviePicker.Api.Domain.Admin;
using Xunit;

namespace MoviePicker.Api.Tests.Domain.Admin;

public sealed class UsageFunnelTests
{
    private static readonly UsageCountTotal[] Counts =
    [
        new("event_link_opened", "visitor.open", 40),
        new("event_link_opened", "visitor.full", 2),
        new("event_link_opened", "visitor.closed", 8),
        new("event_link_opened", "account.open", 10),
        new("join_prompt_clicked", "register", 12),
        new("join_prompt_clicked", "login", 6),
        new("user_signed_up", "email.event", 5),
        new("user_signed_up", "google.event", 3),
        new("user_signed_up", "email.other", 4),
        new("user_logged_in", "github.event", 4),
        new("event_joined", "new_account", 3),
        new("event_joined", "new_account", 4),
        new("event_joined", "existing_account", 13),
        new("recap_viewed", "visitor", 9)
    ];

    [Fact]
    public void From_WalksTheEventLinkFromTheOpeningToTheArrivalOfANewAccount()
    {
        var funnel = UsageFunnel.From(Counts);

        Assert.Equal(
            [
                (UsageFunnel.OpenedByVisitor, UsageFunnel.BrowserSource, 50L),
                (UsageFunnel.OpenedByVisitorJoinable, UsageFunnel.BrowserSource, 40L),
                (UsageFunnel.PromptRegister, UsageFunnel.BrowserSource, 12L),
                (UsageFunnel.SignedUpFromEvent, UsageFunnel.ServerSource, 8L),
                (UsageFunnel.JoinedNewAccount, UsageFunnel.ServerSource, 7L)
            ],
            funnel.Select(step => (step.Key, step.Source, step.Value)));
    }

    [Fact]
    public void From_NoCounts_GivesEveryStepAtZero()
    {
        var funnel = UsageFunnel.From([]);

        Assert.Equal(5, funnel.Count);
        Assert.All(funnel, step => Assert.Equal(0, step.Value));
    }

    [Fact]
    public void StepKeys_AreTheOnesOfTheUsageScript()
    {
        Assert.Equal(
            ["opened_by_visitor", "opened_by_visitor_joinable", "prompt_register", "signed_up_from_event", "joined_new_account"],
            UsageFunnel.From([]).Select(step => step.Key));
    }
}
