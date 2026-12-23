namespace MoviePicker.Api.Application;

public static class BrandedEmailText
{
    public static string Render(BrandedEmail email)
    {
        var separator = email.Lang == "fr" ? " : " : ": ";
        List<string> blocks = [.. email.Lead];
        if (email.Facts.Count > 0)
            blocks.Add(string.Join("\n", email.Facts.Select(fact => fact.Caption + separator + fact.Value)));
        blocks.AddRange(email.AfterFacts);
        if (email.Button is { } button)
            blocks.Add(LineOf(button));
        blocks.AddRange(email.Outro);
        if (email.OutroLink is { } link)
            blocks.Add(LineOf(link));
        blocks.Add($"Movie Picker\n{email.SiteUrl.TrimEnd('/')}");
        return string.Join("\n\n", blocks);

        string LineOf(EmailLink link) => link.Label + separator + link.Url;
    }
}
