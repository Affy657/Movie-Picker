using MoviePicker.Api.Domain.Moderation;

namespace MoviePicker.Api.Application.UseCases.Admin;

public static class ModerationAuditReason
{
    public static string? OfPhoto(PhotoReport report, ModerationRule? rule, string? note) =>
        Join(
            ("kind", ReportedPhotos.CodeOf(report.Kind)),
            ("key", report.PhotoKey),
            ("rule", rule is { } decided ? ModerationRules.CodeOf(decided) : null),
            ("note", note));

    public static string? OfAccount(ModerationRule? rule, string? note) =>
        Join(("rule", rule is { } decided ? ModerationRules.CodeOf(decided) : null), ("note", note));

    private static string? Join(params (string Name, string? Value)[] fields)
    {
        var written = fields
            .Where(field => !string.IsNullOrWhiteSpace(field.Value))
            .Select(field => $"{field.Name}={field.Value!.Trim()}")
            .ToList();
        return written.Count == 0 ? null : string.Join(' ', written);
    }
}
