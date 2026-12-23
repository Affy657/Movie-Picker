using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Application;

public sealed record EmailFact(string Caption, string Value);

public sealed record EmailLink(string Label, string Url);

public sealed record BrandedEmail(string Lang, string Subject, string Preheader, IReadOnlyList<string> Lead, string SiteUrl)
{
    public IReadOnlyList<EmailFact> Facts { get; init; } = [];

    public IReadOnlyList<string> AfterFacts { get; init; } = [];

    public EmailLink? Button { get; init; }

    public string? CopyLinkPrompt { get; init; }

    public IReadOnlyList<string> Outro { get; init; } = [];

    public EmailLink? OutroLink { get; init; }

    public EmailMessage To(string address, string tag) =>
        new(address, Subject, BrandedEmailHtml.Render(this), BrandedEmailText.Render(this), tag);
}
