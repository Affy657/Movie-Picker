using MoviePicker.Api.Application.Ports;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class RequestOriginAccessor : IRequestOriginAccessor
{
    private readonly IHttpContextAccessor _httpContextAccessor;

    public RequestOriginAccessor(IHttpContextAccessor httpContextAccessor)
    {
        _httpContextAccessor = httpContextAccessor;
    }

    public RequestOrigin GetOrigin()
    {
        if (_httpContextAccessor.HttpContext is not { } httpContext)
            return new RequestOrigin(null, CatalogLanguage.French);
        var userAgent = httpContext.Request.Headers.UserAgent.ToString();
        return new RequestOrigin(
            string.IsNullOrWhiteSpace(userAgent) ? null : userAgent,
            RequestLanguageModelBinder.LanguageOf(httpContext.Request));
    }
}
