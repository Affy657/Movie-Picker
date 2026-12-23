using System.Net;
using System.Text;
using System.Text.RegularExpressions;

namespace MoviePicker.Api.Application;

public static partial class BrandedEmailHtml
{
    public const string LogoPath = "/icons/clap-192x192.png";
    public const string DarkLogoPath = "/icons/clap-dark-192x192.png";

    private const string FontStack = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";
    private const string Page = "#f4f6fa";
    private const string Card = "#ffffff";
    private const string Ink = "#0f172a";
    private const string Muted = "#475569";
    private const string Brand = "#2563eb";
    private const string LinkText = "#1d4ed8";
    private const string Small = $"font-size:14px;line-height:21px;color:{Muted};";

    private const string DarkMode = """
        <style>
        @media (prefers-color-scheme: dark) {
        .page { background-color: #0a0f1c !important; }
        .card { background-color: #131a2b !important; }
        .ink { color: #f1f5f9 !important; }
        .muted { color: #a3b1c6 !important; }
        .link { color: #93c5fd !important; }
        .word { color: #f8fafc !important; }
        .picker { color: #60a5fa !important; }
        .logo-light { display: none !important; }
        .logo-dark { display: block !important; }
        }
        </style>
        """;

    private static readonly string PreheaderPadding = string.Concat(Enumerable.Repeat("&#847;&zwnj;&nbsp;", 80));

    public static string Render(BrandedEmail email)
    {
        var siteUrl = email.SiteUrl.TrimEnd('/');
        var html = new StringBuilder();
        html.Append($"""
            <!DOCTYPE html>
            <html lang="{Encode(email.Lang)}">
            <head>
            <meta charset="utf-8">
            <meta name="viewport" content="width=device-width, initial-scale=1">
            <meta name="color-scheme" content="light dark">
            <meta name="supported-color-schemes" content="light dark">
            <title>{Encode(email.Subject)}</title>
            {DarkMode}
            </head>
            <body class="page" style="margin:0;padding:0;background-color:{Page};">
            <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">{Encode(email.Preheader)}{PreheaderPadding}</div>
            <table role="presentation" class="page" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:{Page};">
            <tr><td align="center" style="padding:28px 16px;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px;">
            <tr><td style="padding:0 4px 16px 4px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td style="padding-right:10px;vertical-align:middle;"><img class="logo-light" src="{Encode(siteUrl + LogoPath)}" width="36" height="36" alt="" style="display:block;border:0;outline:none;"><!--[if !mso]><!--><img class="logo-dark" src="{Encode(siteUrl + DarkLogoPath)}" width="36" height="36" alt="" style="display:none;border:0;outline:none;"><!--<![endif]--></td>
            <td class="word" style="vertical-align:middle;font-family:{FontStack};font-size:20px;line-height:26px;font-weight:700;color:{Ink};">movie <span class="picker" style="color:{Brand};">picker</span></td>
            </tr></table>
            </td></tr>
            <tr><td class="card ink" style="background-color:{Card};border-radius:12px;padding:28px 24px;font-family:{FontStack};font-size:16px;line-height:24px;color:{Ink};">
            <h1 class="ink" style="margin:0 0 16px 0;font-family:{FontStack};font-size:24px;line-height:30px;font-weight:700;color:{Ink};">{Prose(email.Subject)}</h1>

            """);
        html.AppendJoin('\n', BlocksOf(email));
        html.Append($"""

            </td></tr>
            <tr><td class="muted" align="center" style="padding:20px 8px 0 8px;font-family:{FontStack};font-size:13px;line-height:19px;color:{Muted};">Movie Picker<br><a class="muted" href="{Encode(siteUrl)}" style="color:{Muted};">{Encode(WithoutScheme(siteUrl))}</a></td></tr>
            </table>
            </td></tr>
            </table>
            </body>
            </html>
            """);
        return html.ToString();
    }

    private static List<string> BlocksOf(BrandedEmail email)
    {
        List<string> blocks = [.. email.Lead.Select(Paragraph)];
        if (email.Facts.Count > 0)
            blocks.Add(FactTable(email.Facts));
        blocks.AddRange(email.AfterFacts.Select(Paragraph));
        if (email.Button is { } button)
        {
            blocks.Add(ButtonOf(button));
            if (email.CopyLinkPrompt is { } prompt)
                blocks.Add(SmallPrint($"{Prose(prompt)}<br>{Anchor(button.Url, button.Url, "word-break:break-all;")}"));
        }
        blocks.AddRange(email.Outro.Select(paragraph => SmallPrint(Prose(paragraph))));
        if (email.OutroLink is { } link)
            blocks.Add(SmallPrint(Anchor(link.Url, link.Label)));
        return blocks;
    }

    private static string Paragraph(string text) => $"""<p style="margin:0 0 16px 0;">{Prose(text)}</p>""";

    private static string SmallPrint(string html) => $"""<p class="muted" style="margin:0 0 16px 0;{Small}">{html}</p>""";

    private static string FactTable(IReadOnlyList<EmailFact> facts) =>
        """<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:4px 0 20px 0;">"""
        + string.Concat(facts.Select(FactRow))
        + "</table>";

    private static string FactRow(EmailFact fact) =>
        $"""<tr><td class="muted" style="padding:3px 20px 3px 0;vertical-align:top;font-family:{FontStack};font-size:16px;line-height:24px;color:{Muted};">{Encode(fact.Caption)}</td><td class="ink" style="padding:3px 0;font-family:{FontStack};font-size:16px;line-height:24px;font-weight:600;color:{Ink};">{Encode(fact.Value)}</td></tr>""";

    private static string ButtonOf(EmailLink button) =>
        $"""<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:24px 0;"><tr><td style="border-radius:8px;background-color:{Brand};"><a href="{Encode(button.Url)}" style="display:inline-block;padding:14px 24px;font-family:{FontStack};font-size:16px;line-height:20px;font-weight:700;color:#ffffff;text-decoration:none;border-radius:8px;">{Encode(button.Label)}</a></td></tr></table>""";

    private static string Anchor(string url, string label, string wrapping = "") =>
        $"""<a class="link" href="{Encode(url)}" style="color:{LinkText};{wrapping}">{Encode(label)}</a>""";

    private static string Prose(string text)
    {
        var encoded = Encode(text).Replace("e-mail", """<span style="white-space:nowrap;">e-mail</span>""", StringComparison.Ordinal);
        var joined = SpaceBeforePunctuation().Replace(encoded, "&nbsp;");
        return EmailAddress().Replace(joined, match => Anchor($"mailto:{match.Value}", match.Value, "white-space:nowrap;"));
    }

    private static string Encode(string value) => WebUtility.HtmlEncode(value);

    private static string WithoutScheme(string url)
    {
        var marker = url.IndexOf("://", StringComparison.Ordinal);
        return marker < 0 ? url : url[(marker + 3)..];
    }

    [GeneratedRegex(" (?=[?!:])", RegexOptions.CultureInvariant, 1000)]
    private static partial Regex SpaceBeforePunctuation();

    [GeneratedRegex(@"[a-z0-9.]+@[a-z0-9-]+(\.[a-z0-9-]+)+", RegexOptions.CultureInvariant, 1000)]
    private static partial Regex EmailAddress();
}
