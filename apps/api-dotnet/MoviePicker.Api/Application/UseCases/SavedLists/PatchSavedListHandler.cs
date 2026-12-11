using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.SavedLists;

public sealed class PatchSavedListHandler : IPatchSavedListHandler
{
    private readonly ISavedListRepository _saved;

    public PatchSavedListHandler(ISavedListRepository saved)
    {
        _saved = saved;
    }

    public async Task HandleAsync(
        string userId,
        string savedListId,
        PatchSavedListRequest request,
        CancellationToken ct = default)
    {
        var saved = await _saved.GetAsync(userId, savedListId, ct) ?? throw Errors.SavedListNotFound();
        if (saved.SourceType == ListSourceType.LetterboxdTop
            && request.ShowsRanksOnCards is { } showsRanks
            && showsRanks != saved.ShowsRanksOnCards
            && !await _saved.SetShowsRanksOnCardsAsync(userId, savedListId, showsRanks, ct))
            throw Errors.SavedListNotFound();
    }
}
