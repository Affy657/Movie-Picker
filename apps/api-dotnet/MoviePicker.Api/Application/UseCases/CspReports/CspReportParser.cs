using System.Text.Json;

namespace MoviePicker.Api.Application.UseCases.CspReports;

public static class CspReportParser
{
    public const int MaxViolationsPerReport = 20;
    public const int MaxValueLength = 2048;

    private const string ReportingApiViolationType = "csp-violation";

    private static readonly FieldNames LegacyFields = new(
        "document-uri", "referrer", "blocked-uri", "effective-directive", "violated-directive",
        "disposition", "source-file", "line-number", "column-number", "script-sample");

    private static readonly FieldNames ReportingApiFields = new(
        "documentURL", "referrer", "blockedURL", "effectiveDirective", "violatedDirective",
        "disposition", "sourceFile", "lineNumber", "columnNumber", "sample");

    public static IReadOnlyList<CspViolation> Parse(string body)
    {
        JsonDocument document;
        try
        {
            document = JsonDocument.Parse(body);
        }
        catch (JsonException)
        {
            return [];
        }

        using (document)
        {
            return ViolationsOf(document.RootElement).Take(MaxViolationsPerReport).ToList();
        }
    }

    private static List<CspViolation> ViolationsOf(JsonElement root)
    {
        if (root.ValueKind == JsonValueKind.Object
            && root.TryGetProperty("csp-report", out var legacy)
            && legacy.ValueKind == JsonValueKind.Object)
            return [Read(legacy, LegacyFields)];

        if (IsCspViolation(root))
            return [Read(root.GetProperty("body"), ReportingApiFields)];

        if (root.ValueKind != JsonValueKind.Array)
            return [];

        return root.EnumerateArray()
            .Where(IsCspViolation)
            .Select(report => Read(report.GetProperty("body"), ReportingApiFields))
            .ToList();
    }

    private static bool IsCspViolation(JsonElement report) =>
        report.ValueKind == JsonValueKind.Object
        && report.TryGetProperty("type", out var type)
        && type.ValueKind == JsonValueKind.String
        && type.GetString() == ReportingApiViolationType
        && report.TryGetProperty("body", out var body)
        && body.ValueKind == JsonValueKind.Object;

    private static CspViolation Read(JsonElement report, FieldNames fields)
    {
        var effective = Text(report, fields.EffectiveDirective);
        var directive = effective.Length > 0 ? effective : FirstWord(Text(report, fields.ViolatedDirective));
        return new CspViolation(
            Text(report, fields.DocumentUrl),
            Text(report, fields.Referrer),
            Text(report, fields.BlockedUrl),
            directive,
            Text(report, fields.Disposition),
            Text(report, fields.SourceFile),
            Number(report, fields.LineNumber),
            Number(report, fields.ColumnNumber),
            Text(report, fields.Sample));
    }

    private static string FirstWord(string value)
    {
        var space = value.IndexOf(' ');
        return space < 0 ? value : value[..space];
    }

    private static string Text(JsonElement report, string name)
    {
        if (!report.TryGetProperty(name, out var value) || value.ValueKind != JsonValueKind.String)
            return string.Empty;
        var text = value.GetString() ?? string.Empty;
        return text.Length > MaxValueLength ? text[..MaxValueLength] : text;
    }

    private static int? Number(JsonElement report, string name) =>
        report.TryGetProperty(name, out var value)
        && value.ValueKind == JsonValueKind.Number
        && value.TryGetInt32(out var number)
            ? number
            : null;

    private sealed record FieldNames(
        string DocumentUrl,
        string Referrer,
        string BlockedUrl,
        string EffectiveDirective,
        string ViolatedDirective,
        string Disposition,
        string SourceFile,
        string LineNumber,
        string ColumnNumber,
        string Sample);
}
