using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.YearReviews;

public sealed class GetPersonalYearReviewHandler : IGetPersonalYearReviewHandler
{
    private readonly YearReviewNightsReader _nights;
    private readonly IUserRepository _users;
    private readonly TimeProvider _clock;

    public GetPersonalYearReviewHandler(YearReviewNightsReader nights, IUserRepository users, TimeProvider clock)
    {
        _nights = nights;
        _users = users;
        _clock = clock;
    }

    public async Task<PersonalYearReviewResponse> HandleAsync(string userId, int year, CancellationToken ct = default)
    {
        var now = _clock.GetUtcNow();
        if (!YearReviewCalendar.IsOpen(year, now))
            throw Errors.YearReviewNotFound();

        var nights = await _nights.ReadAsync([userId], year, now, ct);
        var accountIds = nights.Participants
            .Select(participant => participant.UserId)
            .OfType<string>()
            .Append(userId)
            .Distinct(StringComparer.Ordinal)
            .ToList();
        var people = await _users.ListByIdsAsync(accountIds, ct);

        return PersonalYearReview.Build(new PersonalYearReviewData(
            userId,
            year,
            now,
            nights,
            people.ToDictionary(user => user.Id, StringComparer.Ordinal)));
    }
}
