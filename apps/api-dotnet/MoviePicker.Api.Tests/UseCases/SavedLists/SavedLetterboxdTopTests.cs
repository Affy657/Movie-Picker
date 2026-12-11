using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using Xunit;
using static MoviePicker.Api.Tests.UseCases.SavedLists.SavedListTestKit;

namespace MoviePicker.Api.Tests.UseCases.SavedLists;

public sealed class SavedLetterboxdTopTests
{
    private const string TopId = "top-500";

    private readonly SavedListTestKit _kit = new();

    private static LetterboxdTopEntry Entry(int rank, int tmdbId) => new(
        rank,
        $"film-{rank}",
        new LetterboxdTopFilm
        {
            TmdbId = tmdbId,
            Year = "1962",
            VoteAverage = 8.6,
            RuntimeMinutes = 133,
            GenreIds = [18],
            French = new LetterboxdTopTitle($"Titre {tmdbId}", $"/posters/fr-{tmdbId}.jpg"),
            English = new LetterboxdTopTitle($"Title {tmdbId}", $"/posters/en-{tmdbId}.jpg")
        });

    private Task RankingIsAsync(params LetterboxdTopEntry[] entries) =>
        _kit.LetterboxdTop.SaveRankingAsync(new LetterboxdTopRanking(Start, Start, entries));

    [Fact]
    public async Task Saving_TheTop_NamesItAndShowsRanksOnCardsFromTheStart()
    {
        await RankingIsAsync(Entry(1, 14537), Entry(2, 25237));
        await _kit.WatchElsewhereAsync(25237);

        var summary = await _kit.SaveAsync(ListSourceType.LetterboxdTop, " Top-500 ");

        Assert.Equal(
            (ListSourceType.LetterboxdTop, TopId, "Top 500 Letterboxd", 2, 1, false, true),
            (summary.SourceType, summary.SourceId, summary.Name, summary.ItemCount, summary.WatchedCount, summary.Unavailable, summary.ShowsRanksOnCards));
        Assert.Equal(["/posters/fr-14537.jpg", "/posters/fr-25237.jpg"], summary.PosterPaths);
    }

    [Fact]
    public async Task Saving_TheTopBeforeItsFirstRanking_StillSavesIt()
    {
        var summary = await _kit.SaveAsync(ListSourceType.LetterboxdTop, TopId);

        Assert.Equal(("Top 500 Letterboxd", 0, true), (summary.Name, summary.ItemCount, summary.Unavailable));
        Assert.Single(await _kit.Saved.ListByOwnerAsync(Owner));
    }

    [Fact]
    public async Task Saving_AnotherLetterboxdList_IsRefused()
    {
        await _kit.MovieLists.AccountAsync(Owner);

        var ex = await Assert.ThrowsAsync<BadRequestException>(() =>
            _kit.SaveHandler().HandleAsync(Owner, Request(ListSourceType.LetterboxdTop, "top-250")));

        Assert.Equal(ErrorCodes.ListSourceNotSavable, ex.Reason);
    }

    [Fact]
    public async Task Saving_ASaga_DoesNotShowRanksOnCards()
    {
        _kit.SagaHas(HarryPotter, HarryPotterName, HarryPotterFilms());

        var summary = await _kit.SaveSagaAsync();

        Assert.False(summary.ShowsRanksOnCards);
    }

    [Fact]
    public async Task Reading_TheSavedTop_ListsItsFilmsInRankOrder()
    {
        await RankingIsAsync(Entry(1, 14537), Entry(3, 25237));
        var summary = await _kit.SaveAsync(ListSourceType.LetterboxdTop, TopId);

        var detail = await _kit.GetHandler().HandleAsync(Owner, summary.Id);

        Assert.Equal([(14537, "Titre 14537"), (25237, "Titre 25237")], detail.Items.Select(item => (item.TmdbId, item.Title)));
        Assert.True(detail.ShowsRanksOnCards);
    }

    [Fact]
    public async Task Patching_TheRankSetting_IsKeptForThatListOnly()
    {
        await RankingIsAsync(Entry(1, 14537));
        var summary = await _kit.SaveAsync(ListSourceType.LetterboxdTop, TopId);

        await _kit.PatchHandler().HandleAsync(Owner, summary.Id, new PatchSavedListRequest { ShowsRanksOnCards = false });

        var listed = await _kit.ListHandler().HandleAsync(Owner, null, null);
        Assert.False(Assert.Single(listed.Items).ShowsRanksOnCards);
    }

    [Fact]
    public async Task Patching_SomeoneElsesList_IsNotFound()
    {
        await RankingIsAsync(Entry(1, 14537));
        var summary = await _kit.SaveAsync(ListSourceType.LetterboxdTop, TopId);

        var ex = await Assert.ThrowsAsync<NotFoundException>(() =>
            _kit.PatchHandler().HandleAsync(Stranger, summary.Id, new PatchSavedListRequest { ShowsRanksOnCards = false }));

        Assert.Equal(ErrorCodes.SavedListNotFound, ex.Reason);
        Assert.True((await _kit.Saved.GetAsync(Owner, summary.Id))!.ShowsRanksOnCards);
    }

    [Fact]
    public async Task Patching_WithoutAnyChange_LeavesTheSettingAsItWas()
    {
        await RankingIsAsync(Entry(1, 14537));
        var summary = await _kit.SaveAsync(ListSourceType.LetterboxdTop, TopId);

        await _kit.PatchHandler().HandleAsync(Owner, summary.Id, new PatchSavedListRequest());

        Assert.True((await _kit.Saved.GetAsync(Owner, summary.Id))!.ShowsRanksOnCards);
    }

    [Fact]
    public async Task Patching_TheRankSettingOfAnotherKindOfList_StoresNothing()
    {
        var saga = await _kit.Saved.AddIfAbsentAsync(new SavedList
        {
            OwnerId = Owner,
            SourceType = ListSourceType.TmdbCollection,
            SourceId = "1241",
            Name = "Harry Potter - Saga",
            CreatedAt = Start
        });

        await _kit.PatchHandler().HandleAsync(Owner, saga.Id, new PatchSavedListRequest { ShowsRanksOnCards = true });

        Assert.False((await _kit.Saved.GetAsync(Owner, saga.Id))!.ShowsRanksOnCards);
    }
}
