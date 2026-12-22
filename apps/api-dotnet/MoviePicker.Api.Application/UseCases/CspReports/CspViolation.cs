namespace MoviePicker.Api.Application.UseCases.CspReports;

public sealed record CspViolation(
    string DocumentUrl,
    string Referrer,
    string BlockedUrl,
    string EffectiveDirective,
    string Disposition,
    string SourceFile,
    int? LineNumber,
    int? ColumnNumber,
    string Sample);
