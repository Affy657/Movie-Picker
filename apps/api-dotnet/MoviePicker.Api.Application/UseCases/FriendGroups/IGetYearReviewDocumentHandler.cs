using MoviePicker.Api.Application.UseCases.Shared;

namespace MoviePicker.Api.Application.UseCases.FriendGroups;

public interface IGetYearReviewDocumentHandler
{
    Task<ShareDocument> HandleAsync(string slug, string apiPublicBaseUrl, CancellationToken ct = default);
}
