using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.LetterboxdImport;

public interface IStartLetterboxdSyncHandler
{
    Task<LetterboxdImportStartResponse> HandleAsync(string userId, bool automatic, CancellationToken ct = default);
}

public interface IStartLetterboxdExportImportHandler
{
    Task<LetterboxdImportStartResponse> HandleAsync(
        string userId,
        LetterboxdExportStartRequest request,
        CancellationToken ct = default);
}

public interface IGetLetterboxdImportsHandler
{
    Task<LetterboxdImportsResponse> HandleAsync(string userId, CancellationToken ct = default);
}

public sealed class StartLetterboxdSyncHandler : IStartLetterboxdSyncHandler
{
    private readonly IUserRepository _users;
    private readonly LetterboxdSyncAdmission _admission;
    private readonly LetterboxdImportStarter _starter;
    private readonly TimeProvider _clock;

    public StartLetterboxdSyncHandler(
        IUserRepository users,
        LetterboxdSyncAdmission admission,
        LetterboxdImportStarter starter,
        TimeProvider clock)
    {
        _users = users;
        _admission = admission;
        _starter = starter;
        _clock = clock;
    }

    public async Task<LetterboxdImportStartResponse> HandleAsync(string userId, bool automatic, CancellationToken ct = default)
    {
        var user = await _users.GetByIdAsync(userId, ct) ?? throw Errors.UserNotFound();
        var running = user.LetterboxdUsername is null
            ? null
            : await _starter.FindRunningAsync(userId, LetterboxdImportKind.Sync, user.LetterboxdUsername, ct);
        if (running is not null)
            return Started(running);

        if (await _admission.AdmitAsync(user, force: !automatic, ct) is not { } admitted)
            return new LetterboxdImportStartResponse { Skipped = true };

        return Started(await _starter.StartAsync(
            new LetterboxdBackgroundImport
            {
                UserId = userId,
                Kind = LetterboxdImportKind.Sync,
                Automatic = automatic,
                Username = user.LetterboxdUsername,
                Phase = LetterboxdImportPhase.Reading,
                Lists = [.. admitted.Lists.Select(list => new LetterboxdListTally(list))]
            },
            ct));
    }

    private LetterboxdImportStartResponse Started(LetterboxdBackgroundImport import) => new() { Import = import.ToResponse(_clock.GetUtcNow()) };
}

public sealed class StartLetterboxdExportImportHandler : IStartLetterboxdExportImportHandler
{
    private readonly IUserRepository _users;
    private readonly LetterboxdImportStarter _starter;
    private readonly TimeProvider _clock;

    public StartLetterboxdExportImportHandler(IUserRepository users, LetterboxdImportStarter starter, TimeProvider clock)
    {
        _users = users;
        _starter = starter;
        _clock = clock;
    }

    public async Task<LetterboxdImportStartResponse> HandleAsync(
        string userId,
        LetterboxdExportStartRequest request,
        CancellationToken ct = default)
    {
        var watched = request.Watched ?? [];
        var watchlist = request.Watchlist ?? [];
        if (watched.Count + watchlist.Count == 0)
            throw Errors.LetterboxdExportEmpty();
        await _users.RequireAccountAsync(userId, ct);
        if (await _starter.FindRunningAsync(userId, LetterboxdImportKind.Export, username: null, ct) is not null)
            throw Errors.LetterboxdImportRunning();

        LetterboxdQueuedFilm[] films = [.. Queued(LetterboxdImportTarget.Watched, watched, 0), .. Queued(LetterboxdImportTarget.Watchlist, watchlist, watched.Count)];
        var started = await _starter.StartAsync(
            new LetterboxdBackgroundImport
            {
                UserId = userId,
                Kind = LetterboxdImportKind.Export,
                Phase = LetterboxdImportPhase.Importing,
                Films = films,
                Total = films.Length,
                Lists =
                [
                    .. films.CountBy(film => film.Target).Select(list => new LetterboxdListTally(list.Key) { TotalOnLetterboxd = list.Value })
                ]
            },
            ct);
        return new LetterboxdImportStartResponse { Import = started.ToResponse(_clock.GetUtcNow()) };
    }

    private static IEnumerable<LetterboxdQueuedFilm> Queued(
        LetterboxdImportTarget target,
        IReadOnlyList<LetterboxdExportFilmRequest> films,
        int before) =>
        films.Select((film, index) => new LetterboxdQueuedFilm(
            before + index + 1,
            target,
            film.Title.Trim(),
            film.Year.Trim(),
            Rating: target == LetterboxdImportTarget.Watched ? film.Rating : null,
            WatchedOn: target == LetterboxdImportTarget.Watched ? film.WatchedOn : null));
}

public sealed class GetLetterboxdImportsHandler : IGetLetterboxdImportsHandler
{
    private readonly ILetterboxdImportRepository _imports;
    private readonly IWatchedTitleRepository _watched;
    private readonly TimeProvider _clock;

    public GetLetterboxdImportsHandler(ILetterboxdImportRepository imports, IWatchedTitleRepository watched, TimeProvider clock)
    {
        _imports = imports;
        _watched = watched;
        _clock = clock;
    }

    public async Task<LetterboxdImportsResponse> HandleAsync(string userId, CancellationToken ct = default)
    {
        var imports = await _imports.ListProgressByUserIdAsync(userId, ct);
        var export = Of(imports, LetterboxdImportKind.Export);
        return new LetterboxdImportsResponse
        {
            Sync = Of(imports, LetterboxdImportKind.Sync),
            Export = export,
            WatchedFileImported = BroughtWatchedFilms(export) || await _watched.HasFromLetterboxdFileAsync(userId, ct)
        };
    }

    private static bool BroughtWatchedFilms(LetterboxdImportResponse? export) =>
        export is { Status: LetterboxdImportStatus.Succeeded }
        && export.Lists.Any(list => list.Target == LetterboxdImportTarget.Watched);

    private LetterboxdImportResponse? Of(IReadOnlyList<LetterboxdBackgroundImport> imports, LetterboxdImportKind kind) =>
        imports.FirstOrDefault(import => import.Kind == kind)?.ToResponse(_clock.GetUtcNow());
}
