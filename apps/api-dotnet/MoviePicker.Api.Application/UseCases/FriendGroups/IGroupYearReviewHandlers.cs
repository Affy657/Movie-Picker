using MoviePicker.Api.Application.DTOs;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public interface IGetGroupYearReviewHandler
{
    Task<GroupYearReviewResponse> HandleAsync(string userId, string groupId, int year, CancellationToken ct = default);
}

public interface IListGroupYearReviewYearsHandler
{
    Task<YearReviewYearsResponse> HandleAsync(string userId, string groupId, CancellationToken ct = default);
}

public interface IShareGroupYearReviewHandler
{
    Task<YearReviewShareResponse> HandleAsync(string userId, string groupId, int year, CancellationToken ct = default);
}

public interface IStopSharingGroupYearReviewHandler
{
    Task HandleAsync(string userId, string groupId, int year, CancellationToken ct = default);
}

public interface IGetSharedYearReviewHandler
{
    Task<GroupYearReviewResponse> HandleAsync(string slug, CancellationToken ct = default);
}
