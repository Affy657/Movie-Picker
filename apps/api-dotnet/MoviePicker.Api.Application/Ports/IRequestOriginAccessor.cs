namespace MoviePicker.Api.Application.Ports;

public sealed record RequestOrigin(string? UserAgent, CatalogLanguage Language);

public interface IRequestOriginAccessor
{
    RequestOrigin GetOrigin();
}
