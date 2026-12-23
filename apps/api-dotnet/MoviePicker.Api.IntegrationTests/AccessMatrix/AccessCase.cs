namespace MoviePicker.Api.IntegrationTests.AccessMatrix;

internal sealed record AccessCase(
    string Family,
    string Method,
    string Path,
    string Variant,
    IReadOnlyDictionary<string, string> Verdicts)
{
    public const string Allowed = "oui";
    public const string WithoutEffect = "sans effet";

    public string Route => $"{Method} {Path}";

    public string Key => Variant.Length == 0 ? Route : $"{Route} ({Variant})";
}
