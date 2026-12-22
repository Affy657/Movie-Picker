using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Profile;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.ProfileShare;

public sealed class GetProfileShareDocumentHandler : IGetProfileShareDocumentHandler
{
    private const string ProfileType = "profile";

    private readonly IUserRepository _users;
    private readonly PublicProfileContent _profileContent;
    private readonly IWebShellSource _shell;
    private readonly MoviePickerOptions _options;

    public GetProfileShareDocumentHandler(
        IUserRepository users,
        PublicProfileContent profileContent,
        IWebShellSource shell,
        IOptions<MoviePickerOptions> options)
    {
        _users = users;
        _profileContent = profileContent;
        _shell = shell;
        _options = options.Value;
    }

    public Task<ShareDocument> HandleAsync(string handle, string apiPublicBaseUrl, CancellationToken ct = default) =>
        RenderAsync(handle, FrontRoutes.Profile, apiPublicBaseUrl, ct);

    public Task<ShareDocument> HandleSectionAsync(
        string handle,
        string section,
        string apiPublicBaseUrl,
        CancellationToken ct = default)
    {
        var known = FrontRoutes.ProfileSections.FirstOrDefault(candidate =>
            string.Equals(candidate, section, StringComparison.OrdinalIgnoreCase));
        return known is null
            ? NotFoundAsync(ct)
            : RenderAsync(handle, canonicalHandle => FrontRoutes.ProfileSection(canonicalHandle, known), apiPublicBaseUrl, ct);
    }

    private async Task<ShareDocument> RenderAsync(
        string handle,
        Func<string, string> pathOf,
        string apiPublicBaseUrl,
        CancellationToken ct)
    {
        var webBase = _options.ResolvedWebBaseUrl();
        var user = await _users.GetByHandleAsync(HandlePolicy.Normalize(handle), ct);
        if (user is not { IsProfilePublic: true })
            return await NotFoundAsync(ct);

        var preview = Describe(
            user,
            webBase,
            pathOf,
            apiPublicBaseUrl.Trim().TrimEnd('/'),
            await _profileContent.ShowsSomethingAsync(PublicProfileRef.Of(user), ct));
        return new ShareDocument(200, SharePreviewHead.Render(await _shell.GetShellAsync(ct), preview));
    }

    private async Task<ShareDocument> NotFoundAsync(CancellationToken ct) =>
        new(404, SharePreviewHead.Render(
            await _shell.GetShellAsync(ct),
            SharePreview.Generic(_options.ResolvedWebBaseUrl())));

    private static SharePreview Describe(
        User user,
        string webBase,
        Func<string, string> pathOf,
        string apiBase,
        bool indexable)
    {
        var person = DisplayedPerson.From(user);
        var canonical = webBase + pathOf(person.Handle);
        var image = BannerImage(user, apiBase);
        return new SharePreview(
            canonical,
            webBase + FrontRoutes.Home,
            ServerCopy.SharePreviews.ProfileTitle(person.DisplayName, person.Handle),
            DescriptionOf(user.Bio, person),
            image ?? SharePreview.SiteImage(webBase),
            image is null ? SharePreview.SiteName : ServerCopy.SharePreviews.BannerOf(person.DisplayName))
        {
            OgType = ProfileType,
            Indexable = indexable
        };
    }

    private static string? BannerImage(User user, string apiBase)
    {
        var imageUrl = ProfileBannerResponse.From(user)?.ImageUrl;
        if (string.IsNullOrEmpty(imageUrl))
            return null;
        return imageUrl.StartsWith('/') ? apiBase + imageUrl : imageUrl;
    }

    private static string DescriptionOf(string? bio, DisplayedPerson person)
    {
        var text = bio?.Trim();
        return string.IsNullOrEmpty(text)
            ? ServerCopy.SharePreviews.ProfileDescription(person.DisplayName, person.Handle)
            : SharePreviewContent.Excerpt(text);
    }
}
