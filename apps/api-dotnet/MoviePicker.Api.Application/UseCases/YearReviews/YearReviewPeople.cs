using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.YearReviews;

public static class YearReviewPeople
{
    public static T PersonOf<T>(IReadOnlyDictionary<string, User> people, string userId, T person) where T : YearReviewPersonResponse
    {
        var user = people.GetValueOrDefault(userId);
        person.UserId = userId;
        person.DisplayName = user?.DisplayName ?? string.Empty;
        person.AvatarId = user?.DisplayedAvatarId;
        return person;
    }
}
