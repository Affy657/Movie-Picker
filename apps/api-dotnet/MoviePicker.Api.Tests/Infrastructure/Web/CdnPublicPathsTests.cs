using Microsoft.AspNetCore.Http;
using MoviePicker.Api.Infrastructure.Web;
using Xunit;

namespace MoviePicker.Api.Tests.Infrastructure.Web;

public sealed class CdnPublicPathsTests
{
    [Theory]
    [InlineData("/cdn/v1/posters/tmdb/w185/abc.jpg", "/api/v1/posters/tmdb/w185/abc.jpg", null)]
    [InlineData("/cdn/v1/posters/0123abcd", "/api/v1/posters/0123abcd", null)]
    [InlineData("/cdn/v1/fr-FR/movies/tmdb/27205/details", "/api/v1/movies/tmdb/27205/details", "fr-FR")]
    [InlineData("/cdn/v1/en-US/movies/tmdb/27205/backdrops", "/api/v1/movies/tmdb/27205/backdrops", "en-US")]
    [InlineData("/cdn/v1/fr-FR/movies/tmdb/27205/trigger-warnings", "/api/v1/movies/tmdb/27205/trigger-warnings", "fr-FR")]
    [InlineData("/cdn/v1/fr-FR/movies/tmdb/27205/streaming-links", "/api/v1/movies/tmdb/27205/streaming-links", "fr-FR")]
    [InlineData("/cdn/v1/fr-FR/movies/tmdb/27205/letterboxd-rating", "/api/v1/movies/tmdb/27205/letterboxd-rating", "fr-FR")]
    [InlineData("/cdn/v1/en-US/people/525/credits", "/api/v1/people/525/credits", "en-US")]
    public void PublicCatalogReads_MapToTheirApiRoute(string cdnPath, string apiPath, string? language)
    {
        var route = CdnPublicPaths.Resolve(HttpMethods.Get, new PathString(cdnPath));

        Assert.NotNull(route);
        Assert.Equal(apiPath, route.ApiPath.Value);
        Assert.Equal(language, route.Language);
    }

    [Theory]
    [InlineData("/api/v1/movies/tmdb/27205/details")]
    [InlineData("/cdn/v1")]
    [InlineData("/cdn/v1/posters")]
    [InlineData("/cdn/v1/posters/")]
    [InlineData("/cdn/v1/fr/movies/tmdb/27205/details")]
    [InlineData("/cdn/v1/fr-fr/movies/tmdb/27205/details")]
    [InlineData("/cdn/v1/de-DE/movies/tmdb/27205/details")]
    [InlineData("/cdn/v1/fr-FR/movies/tmdb/abc/details")]
    [InlineData("/cdn/v1/fr-FR/movies/tmdb/27205/details/more")]
    [InlineData("/cdn/v1/fr-FR/movies/tmdb/27205")]
    [InlineData("/cdn/v1/fr-FR/movies/search")]
    [InlineData("/cdn/v1/fr-FR/auth/me")]
    [InlineData("/cdn/v1/fr-FR/people/525")]
    [InlineData("/cdn/v1/fr-FR/posters/tmdb/w185/abc.jpg")]
    [InlineData("/cdn/v1/posters/..%2Fauth%2Fme")]
    public void AnythingElse_IsNotACdnRoute(string path)
    {
        Assert.Null(CdnPublicPaths.Resolve(HttpMethods.Get, new PathString(path)));
    }

    [Theory]
    [InlineData("POST")]
    [InlineData("PUT")]
    [InlineData("DELETE")]
    public void Writes_AreNeverACdnRoute(string method)
    {
        Assert.Null(CdnPublicPaths.Resolve(method, new PathString("/cdn/v1/fr-FR/movies/tmdb/27205/details")));
    }

    [Fact]
    public void Head_IsServedLikeGet()
    {
        Assert.NotNull(CdnPublicPaths.Resolve(HttpMethods.Head, new PathString("/cdn/v1/posters/0123abcd")));
    }

    [Fact]
    public async Task Middleware_RewritesThePathTakesTheLanguageAndForgetsWhoAsked()
    {
        var context = new DefaultHttpContext();
        context.Request.Method = HttpMethods.Get;
        context.Request.Path = "/cdn/v1/en-US/movies/tmdb/27205/details";
        context.Request.Headers.Cookie = "__session=abc";
        context.Request.Headers.Authorization = "Bearer token";
        context.Request.Headers.AcceptLanguage = "fr-FR";
        HttpRequest? seen = null;
        var middleware = new CdnPublicPathsMiddleware(ctx =>
        {
            seen = ctx.Request;
            return Task.CompletedTask;
        });

        await middleware.InvokeAsync(context);

        Assert.NotNull(seen);
        Assert.Equal("/api/v1/movies/tmdb/27205/details", seen.Path.Value);
        Assert.Equal("en-US", seen.Headers.AcceptLanguage.ToString());
        Assert.False(seen.Headers.ContainsKey("Cookie"));
        Assert.False(seen.Headers.ContainsKey("Authorization"));
    }

    [Fact]
    public async Task Middleware_LeavesOtherRequestsAlone()
    {
        var context = new DefaultHttpContext();
        context.Request.Method = HttpMethods.Get;
        context.Request.Path = "/api/v1/auth/me";
        context.Request.Headers.Cookie = "__session=abc";
        var middleware = new CdnPublicPathsMiddleware(_ => Task.CompletedTask);

        await middleware.InvokeAsync(context);

        Assert.Equal("/api/v1/auth/me", context.Request.Path.Value);
        Assert.Equal("__session=abc", context.Request.Headers.Cookie.ToString());
    }
}
