using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed class GetYearReviewDocumentHandler : IGetYearReviewDocumentHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly GroupYearReviewReader _reader;
    private readonly IPosterImageStore _posters;
    private readonly IWebShellSource _shell;
    private readonly MoviePickerOptions _options;

    public GetYearReviewDocumentHandler(
        IFriendGroupRepository groups,
        GroupYearReviewReader reader,
        IPosterImageStore posters,
        IWebShellSource shell,
        IOptions<MoviePickerOptions> options)
    {
        _groups = groups;
        _reader = reader;
        _posters = posters;
        _shell = shell;
        _options = options.Value;
    }

    public async Task<ShareDocument> HandleAsync(string slug, string apiPublicBaseUrl, CancellationToken ct = default)
    {
        var webBase = _options.ResolvedWebBaseUrl();
        var group = await _groups.FindByYearReviewSlugAsync(slug, ct);
        var share = group?.YearReviewShares.FirstOrDefault(candidate => candidate.Slug == slug);
        var preview = group is null || share is null
            ? SharePreview.Generic(webBase)
            : await DescribeAsync(group, share, webBase, apiPublicBaseUrl.Trim().TrimEnd('/'), ct);
        var html = SharePreviewHead.Render(await _shell.GetShellAsync(ct), preview);
        return new ShareDocument(share is null ? 404 : 200, html);
    }

    private async Task<SharePreview> DescribeAsync(FriendGroup group, YearReviewShare share, string webBase, string apiBase, CancellationToken ct)
    {
        var review = await _reader.ReadAsync(group, share.Year, ct, YearReviewAudience.Public);
        var fallbackImage = SharePreview.SiteImage(webBase);
        var cover = review.Best ?? review.Films.FirstOrDefault(film => !string.IsNullOrEmpty(film.PosterPath));
        var image = await SharePreviewContent.PosterOrAsync(_posters, cover?.PosterPath, apiBase, fallbackImage, ct);
        return new SharePreview(
            webBase + FrontRoutes.YearReview(share.Slug),
            webBase + FrontRoutes.Home,
            ServerCopy.SharePreviews.YearReviewTitle(review.GroupName, review.Year),
            DescriptionOf(review),
            image,
            image == fallbackImage || cover is null ? SharePreview.SiteName : ServerCopy.SharePreviews.PosterOf(cover.Title));
    }

    private static string DescriptionOf(GroupYearReviewResponse review)
    {
        if (review.FilmCount == 0)
            return ServerCopy.SharePreviews.YearReviewEmpty(review.Year);

        var seen = ServerCopy.SharePreviews.YearReviewSeen(review.NightCount, review.FilmCount, review.Year);
        return review.Best is { } best ? seen + ServerCopy.SharePreviews.YearReviewBest(best.Title) : seen;
    }
}
