using MoviePicker.Api.Application.DTOs;

namespace MoviePicker.Api.Application.UseCases.YearReviews;

public interface IGetPersonalYearReviewHandler
{
    Task<PersonalYearReviewResponse> HandleAsync(string userId, int year, CancellationToken ct = default);

    Task<YearReviewYearsResponse> ListYearsAsync(string userId, CancellationToken ct = default);
}
