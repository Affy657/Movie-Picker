using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Services;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public sealed class GetGroupYearReviewHandler : IGetGroupYearReviewHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly GroupYearReviewReader _reader;

    public GetGroupYearReviewHandler(IFriendGroupRepository groups, GroupYearReviewReader reader)
    {
        _groups = groups;
        _reader = reader;
    }

    public async Task<GroupYearReviewResponse> HandleAsync(string userId, string groupId, int year, CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        var review = await _reader.ReadAsync(group, year, ct);
        return review.SharedAs(group.YearReviewShareOf(year)?.Slug);
    }
}

public sealed class ListGroupYearReviewYearsHandler : IListGroupYearReviewYearsHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly GroupYearReviewReader _reader;

    public ListGroupYearReviewYearsHandler(IFriendGroupRepository groups, GroupYearReviewReader reader)
    {
        _groups = groups;
        _reader = reader;
    }

    public async Task<YearReviewYearsResponse> HandleAsync(string userId, string groupId, CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        return await _reader.ListYearsAsync(group, ct);
    }
}

public sealed class ShareGroupYearReviewHandler : IShareGroupYearReviewHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly TimeProvider _clock;

    public ShareGroupYearReviewHandler(IFriendGroupRepository groups, TimeProvider clock)
    {
        _groups = groups;
        _clock = clock;
    }

    public async Task<YearReviewShareResponse> HandleAsync(string userId, string groupId, int year, CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        var now = _clock.GetUtcNow();
        if (!GroupYearReview.IsOpen(year, now))
            throw Errors.YearReviewNotFound();
        if (group.YearReviewShareOf(year) is { } existing)
            return new YearReviewShareResponse { Slug = existing.Slug };

        var share = new YearReviewShare(year, SlugGenerator.NewSlug(), now);
        if (await _groups.AddYearReviewShareAsync(group.Id, share, ct))
            return new YearReviewShareResponse { Slug = share.Slug };

        var current = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        var raced = current.YearReviewShareOf(year) ?? throw Errors.YearReviewNotFound();
        return new YearReviewShareResponse { Slug = raced.Slug };
    }
}

public sealed class StopSharingGroupYearReviewHandler : IStopSharingGroupYearReviewHandler
{
    private readonly IFriendGroupRepository _groups;

    public StopSharingGroupYearReviewHandler(IFriendGroupRepository groups) => _groups = groups;

    public async Task HandleAsync(string userId, string groupId, int year, CancellationToken ct = default)
    {
        var group = await FriendGroupPolicy.RequireAsync(_groups, userId, groupId, ct);
        await _groups.RemoveYearReviewShareAsync(group.Id, year, ct);
    }
}

public sealed class GetSharedYearReviewHandler : IGetSharedYearReviewHandler
{
    private readonly IFriendGroupRepository _groups;
    private readonly GroupYearReviewReader _reader;

    public GetSharedYearReviewHandler(IFriendGroupRepository groups, GroupYearReviewReader reader)
    {
        _groups = groups;
        _reader = reader;
    }

    public async Task<GroupYearReviewResponse> HandleAsync(string slug, CancellationToken ct = default)
    {
        var group = await _groups.FindByYearReviewSlugAsync(slug, ct) ?? throw Errors.YearReviewNotFound();
        var share = group.YearReviewShares.First(candidate => candidate.Slug == slug);
        var review = await _reader.ReadAsync(group, share.Year, ct);
        return review.WithoutAccountIds();
    }
}
