namespace MoviePicker.Api.Domain.Admin;

public sealed record UsageCountTotal(string Metric, string Variant, long Count);

public sealed record UsageFunnelStep(string Key, string Source, long Value);

public static class UsageFunnel
{
    public const string OpenedByVisitor = "opened_by_visitor";
    public const string OpenedByVisitorJoinable = "opened_by_visitor_joinable";
    public const string PromptRegister = "prompt_register";
    public const string SignedUpFromEvent = "signed_up_from_event";
    public const string JoinedNewAccount = "joined_new_account";

    public const string BrowserSource = "browser";
    public const string ServerSource = "server";

    private const string VisitorPrefix = "visitor.";
    private const string EventOriginSuffix = "." + UsageCount.EventOrigin;

    public static IReadOnlyList<UsageFunnelStep> From(IReadOnlyList<UsageCountTotal> counts)
    {
        long Sum(string metric, Func<string, bool> keep) =>
            counts.Where(count => count.Metric == metric && keep(count.Variant)).Sum(count => count.Count);

        return
        [
            new(OpenedByVisitor, BrowserSource,
                Sum(UsageCount.EventLinkOpenedMetric, variant => variant.StartsWith(VisitorPrefix, StringComparison.Ordinal))),
            new(OpenedByVisitorJoinable, BrowserSource,
                Sum(UsageCount.EventLinkOpenedMetric, variant => variant == VisitorPrefix + "open")),
            new(PromptRegister, BrowserSource,
                Sum(UsageCount.JoinPromptClickedMetric, variant => variant == "register")),
            new(SignedUpFromEvent, ServerSource,
                Sum(UsageCount.UserSignedUpMetric, variant => variant.EndsWith(EventOriginSuffix, StringComparison.Ordinal))),
            new(JoinedNewAccount, ServerSource,
                Sum(UsageCount.EventJoinedMetric, variant => variant == "new_account"))
        ];
    }
}
