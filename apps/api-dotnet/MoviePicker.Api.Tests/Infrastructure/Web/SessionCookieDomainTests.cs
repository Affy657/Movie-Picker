using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

public sealed class SessionCookieDomainTests
{
    [Theory]
    [InlineData("https://www.movie-picker.fr", "https://api.movie-picker.fr", "movie-picker.fr")]
    [InlineData("https://staging.movie-picker.fr", "https://api.staging.movie-picker.fr", "staging.movie-picker.fr")]
    [InlineData("https://movie-picker.fr", "https://api.movie-picker.fr", "movie-picker.fr")]
    [InlineData("https://WWW.Movie-Picker.fr/", "https://api.movie-picker.fr/api/v1", "movie-picker.fr")]
    public void SiteAndApiUnderOneDomain_ShareTheirParentDomain(string web, string api, string expected)
    {
        Assert.Equal(expected, SessionCookieDomain.Of(web, api));
    }

    [Theory]
    [InlineData("http://localhost:5173", "http://localhost:4000")]
    [InlineData("http://127.0.0.1:5173", "http://127.0.0.1:5010")]
    [InlineData("https://www.movie-picker.fr", "https://www.movie-picker.fr")]
    [InlineData("https://www.example.fr", "https://api.other.fr")]
    [InlineData("https://www.movie-picker.fr", "https://movie-picker-api-abc-ew.a.run.app")]
    [InlineData("https://www.movie-picker.fr", null)]
    [InlineData(null, "https://api.movie-picker.fr")]
    [InlineData("not a url", "https://api.movie-picker.fr")]
    public void HostsWithoutACommonDomain_KeepAHostOnlyCookie(string? web, string? api)
    {
        Assert.Null(SessionCookieDomain.Of(web, api));
    }

    [Theory]
    [InlineData("movie-picker.fr", "/api/v1")]
    [InlineData("staging.movie-picker.fr", "/api/v1/")]
    [InlineData(null, null)]
    public void ASharedDomain_KeepsItsCookieOnTheApi_UnderALongerPathWhenNestedUnderAnother(string? domain, string? expected)
    {
        Assert.Equal(expected, SessionCookieDomain.PathFor(domain));
    }
}
