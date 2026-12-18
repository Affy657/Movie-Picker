using Microsoft.Extensions.DependencyInjection;
using MongoDB.Bson;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.IntegrationTests;

public sealed class YearReviewSnapshotRepositoryContractTests : IClassFixture<MoviePickerApplicationFactory>
{
    private static readonly DateTimeOffset FrozenAt = new(2027, 1, 1, 0, 5, 0, TimeSpan.Zero);

    private readonly MoviePickerApplicationFactory _factory;

    public YearReviewSnapshotRepositoryContractTests(MoviePickerApplicationFactory factory)
    {
        _factory = factory;
        _ = _factory.CreateClient();
    }

    private static string NewId() => ObjectId.GenerateNewId().ToString();

    private async Task WithRepositoryAsync(Func<IYearReviewSnapshotRepository, Task> act)
    {
        using var scope = _factory.Services.CreateScope();
        await act(scope.ServiceProvider.GetRequiredService<IYearReviewSnapshotRepository>());
    }

    private static PersonalYearReviewResponse Review(int year, string title) => new()
    {
        Year = year,
        Me = new YearReviewPersonResponse { UserId = "me", DisplayName = "Léa", AvatarId = "bolt" },
        NightCount = 1,
        FilmCount = 1,
        RuntimeMinutes = 106,
        Films =
        [
            new YearReviewFilmResponse
            {
                MovieId = "m1",
                TmdbId = 42,
                MediaType = MovieMediaType.Tv,
                Title = title,
                Year = "2023",
                GenreIds = [18, 10749],
                NightDate = "2026-11-19",
                ProposerName = "Sam",
                AverageRating = 8.5,
                RatingCount = 2
            }
        ],
        Companions = [new YearReviewCompanionResponse { UserId = "sam", DisplayName = "Sam", NightCount = 1 }]
    };

    private static YearReviewSnapshot<PersonalYearReviewResponse> Snapshot(
        YearReviewSubject subject, string subjectId, int year, PersonalYearReviewResponse review, int filmCount, params string[] people) =>
        new(new YearReviewSnapshotKey(subject, subjectId, year), review, filmCount, people, FrozenAt);

    [Fact]
    public async Task KeepFirst_StoresTheReviewAsItWas_AndIgnoresALaterOne()
    {
        var userId = NewId();
        var key = new YearReviewSnapshotKey(YearReviewSubject.Personal, userId, 2026);

        await WithRepositoryAsync(async snapshots =>
        {
            Assert.Null(await snapshots.FindAsync<PersonalYearReviewResponse>(key));

            var first = await snapshots.KeepFirstAsync(Snapshot(YearReviewSubject.Personal, userId, 2026, Review(2026, "Past Lives"), 1, userId));
            var second = await snapshots.KeepFirstAsync(Snapshot(YearReviewSubject.Personal, userId, 2026, Review(2026, "Aftersun"), 1, userId));
            var found = await snapshots.FindAsync<PersonalYearReviewResponse>(key);

            Assert.Equal("Past Lives", first.Films[0].Title);
            Assert.Equal("Past Lives", second.Films[0].Title);
            var film = Assert.Single(found!.Films);
            Assert.Equal((MovieMediaType.Tv, 8.5, "Sam"), (film.MediaType, film.AverageRating, film.ProposerName));
            Assert.Equal([18, 10749], film.GenreIds);
            Assert.Equal(("sam", 1), (found.Companions[0].UserId, found.Companions[0].NightCount));
            Assert.Equal("bolt", found.Me.AvatarId);
        });
    }

    [Fact]
    public async Task FilmCountsByYear_AndFrozenSubjects_ReadTheSubjectAlone()
    {
        var groupId = NewId();
        var otherGroupId = NewId();

        await WithRepositoryAsync(async snapshots =>
        {
            await snapshots.KeepFirstAsync(Snapshot(YearReviewSubject.Group, groupId, 2025, Review(2025, "A"), 0));
            await snapshots.KeepFirstAsync(Snapshot(YearReviewSubject.Group, groupId, 2026, Review(2026, "B"), 4));
            await snapshots.KeepFirstAsync(Snapshot(YearReviewSubject.Group, otherGroupId, 2026, Review(2026, "C"), 2));
            await snapshots.KeepFirstAsync(Snapshot(YearReviewSubject.Personal, groupId, 2024, Review(2024, "D"), 1));

            var counts = await snapshots.FilmCountsByYearAsync(YearReviewSubject.Group, groupId);
            var frozen = await snapshots.ListFrozenSubjectIdsAsync(YearReviewSubject.Group, 2026);

            Assert.Equal(new Dictionary<int, int> { [2025] = 0, [2026] = 4 }, counts);
            Assert.Contains(groupId, frozen);
            Assert.Contains(otherGroupId, frozen);
            Assert.DoesNotContain(groupId, await snapshots.ListFrozenSubjectIdsAsync(YearReviewSubject.Personal, 2026));
        });
    }

    [Fact]
    public async Task DeleteMentioning_RemovesEveryReviewNamingTheAccount_AndDeleteBySubjectTheGroupAlone()
    {
        var leaving = NewId();
        var friend = NewId();
        var groupId = NewId();
        var keptGroupId = NewId();

        await WithRepositoryAsync(async snapshots =>
        {
            await snapshots.KeepFirstAsync(Snapshot(YearReviewSubject.Personal, leaving, 2026, Review(2026, "A"), 1, leaving, friend));
            await snapshots.KeepFirstAsync(Snapshot(YearReviewSubject.Personal, friend, 2026, Review(2026, "B"), 1, friend, leaving));
            await snapshots.KeepFirstAsync(Snapshot(YearReviewSubject.Group, groupId, 2026, Review(2026, "C"), 1, friend));
            await snapshots.KeepFirstAsync(Snapshot(YearReviewSubject.Group, keptGroupId, 2026, Review(2026, "D"), 1, friend));

            await snapshots.DeleteMentioningAsync(leaving);
            await snapshots.DeleteBySubjectAsync(YearReviewSubject.Group, groupId);

            Assert.Null(await snapshots.FindAsync<PersonalYearReviewResponse>(new YearReviewSnapshotKey(YearReviewSubject.Personal, leaving, 2026)));
            Assert.Null(await snapshots.FindAsync<PersonalYearReviewResponse>(new YearReviewSnapshotKey(YearReviewSubject.Personal, friend, 2026)));
            Assert.Null(await snapshots.FindAsync<PersonalYearReviewResponse>(new YearReviewSnapshotKey(YearReviewSubject.Group, groupId, 2026)));
            Assert.NotNull(await snapshots.FindAsync<PersonalYearReviewResponse>(new YearReviewSnapshotKey(YearReviewSubject.Group, keptGroupId, 2026)));
        });
    }
}
