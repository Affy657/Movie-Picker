using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Application.UseCases.MovieLists;
using MoviePicker.Api.Application.UseCases.UsageCounts;
using MoviePicker.Api.Application.UseCases.Watchlist;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.LetterboxdImport;

public sealed class LetterboxdImportStepRunnerTests
{
    private const string Username = "cinephile";

    private static readonly DateTimeOffset Now = new(2026, 12, 23, 12, 0, 0, TimeSpan.Zero);

    private sealed record Dispatch(string ImportId, int Step, TimeSpan Delay);

    private sealed class RecordingDispatcher : ILetterboxdImportDispatcher
    {
        public Queue<Dispatch> Waiting { get; } = new();

        public List<Dispatch> All { get; } = [];

        public Task DispatchAsync(string importId, int step, TimeSpan delay, CancellationToken ct = default)
        {
            var dispatch = new Dispatch(importId, step, delay);
            Waiting.Enqueue(dispatch);
            All.Add(dispatch);
            return Task.CompletedTask;
        }
    }

    private readonly MovableClock _clock = new(Now);
    private readonly RecordingDispatcher _dispatcher = new();
    private readonly InMemoryLetterboxdImportRepository _imports = new();
    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryWatchlistRepository _watchlist = new();
    private readonly InMemoryWatchedTitleRepository _watched = new();
    private readonly InMemoryUserNotificationRepository _notifications = new();
    private readonly Mock<ILetterboxdWatchlistClient> _letterboxd = new();
    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly Mock<IUsageRecorder> _usage = new();
    private readonly HashSet<string> _unknownTitles = [];
    private readonly HashSet<string> _ambiguousTitles = [];
    private Func<string, bool> _catalogDown = _ => false;
    private Action _onSearch = () => { };
    private User _user = new() { Email = "a@b.c" };

    public LetterboxdImportStepRunnerTests()
    {
        GivenOnLetterboxd(LetterboxdFilmsSnapshot.EmptyWithoutCounter(), LetterboxdFilmsSnapshot.EmptyWithoutCounter());
        _tmdb
            .Setup(t => t.SearchTitlesAsync(
                It.IsAny<string>(), true, It.IsAny<CatalogLanguage>(), It.IsAny<int?>(), It.IsAny<int?>(), It.IsAny<CancellationToken>()))
            .Returns((string title, bool _, CatalogLanguage _, int? _, int? _, CancellationToken _) => SearchAsync(title));
    }

    private Task<IReadOnlyList<TmdbSearchItem>> SearchAsync(string title)
    {
        _onSearch();
        if (_catalogDown(title))
            return Task.FromException<IReadOnlyList<TmdbSearchItem>>(new HttpRequestException("down"));
        if (_unknownTitles.Contains(title))
            return Task.FromResult<IReadOnlyList<TmdbSearchItem>>([]);
        var id = TmdbIdOf(title);
        return Task.FromResult<IReadOnlyList<TmdbSearchItem>>(_ambiguousTitles.Contains(title)
            ? [new(id, MovieMediaType.Movie, title, "2001", null), new(id + 50_000, MovieMediaType.Movie, title, "2001", null)]
            : [new(id, MovieMediaType.Movie, title, "2001", null)]);
    }

    private static int TmdbIdOf(string title) => int.Parse(title.Split(' ')[1], System.Globalization.CultureInfo.InvariantCulture);

    private static LetterboxdFilm Film(int id, int? rating = null) => new($"film-{id}", $"Film {id}", "2001", rating);

    private static LetterboxdFilmsSnapshot Complete(params IEnumerable<LetterboxdFilm> films) => new([.. films], true);

    private void GivenOnLetterboxd(LetterboxdFilmsSnapshot? watchlist = null, LetterboxdFilmsSnapshot? watched = null)
    {
        if (watchlist is not null)
        {
            _letterboxd.Setup(l => l.GetWatchlistAsync(Username, It.IsAny<CancellationToken>())).ReturnsAsync(watchlist);
        }

        if (watched is not null)
        {
            _letterboxd.Setup(l => l.GetWatchedFilmsAsync(Username, It.IsAny<CancellationToken>())).ReturnsAsync(watched);
        }
    }

    private async Task GivenUserAsync(bool syncWatchlist = true, bool syncWatched = true) =>
        _user = await _users.AddAsync(new User
        {
            Email = "a@b.c",
            Handle = "neo",
            LetterboxdUsername = Username,
            LetterboxdSyncWatchlist = syncWatchlist,
            LetterboxdSyncWatched = syncWatched
        });

    private LetterboxdSyncJournal Journal() =>
        new(_users, _notifications, new LetterboxdLinkedCounter(_users, _watchlist, _watched), _usage.Object);

    private LetterboxdImportStarter Starter() =>
        new(_imports, _dispatcher, _clock, NullLogger<LetterboxdImportStarter>.Instance);

    private StartLetterboxdSyncHandler SyncStarter() =>
        new(_users, new LetterboxdSyncAdmission(new RecordingSharedQuota(), Journal(), _clock), Starter(), _clock);

    private LetterboxdImportStepRunner Runner()
    {
        var facts = new MovieListItemFactory(Mock.Of<IPosterImageStore>(), _tmdb.Object, NullLogger<MovieListItemFactory>.Instance);
        var watchedWriter = new LetterboxdWatchedWriter(_watched, _watchlist, _users, facts, _clock);
        var addToWatchlist = new Mock<IAddToWatchlistHandler>();
        addToWatchlist
            .Setup(a => a.HandleAsync(It.IsAny<string>(), It.IsAny<AddWatchlistItemRequest>(), It.IsAny<CancellationToken>()))
            .Returns(async (string userId, AddWatchlistItemRequest request, CancellationToken ct) =>
            {
                await _watchlist.AddAsync(ToItem(userId, request), ct);
                return new WatchlistItemResponse();
            });
        return new LetterboxdImportStepRunner(
            _imports,
            _dispatcher,
            _users,
            new LetterboxdProfileReader(_letterboxd.Object, _watchlist, _watched, watchedWriter, NullLogger<LetterboxdProfileReader>.Instance),
            new LetterboxdImportBatch(
                _tmdb.Object,
                new LetterboxdSelectionsWriter(_watchlist, addToWatchlist.Object, watchedWriter),
                new LetterboxdWatchlistWriter(
                    _watchlist,
                    _watched,
                    addToWatchlist.Object,
                    new InMemoryParticipantRepository(),
                    Mock.Of<IEventRepository>(),
                    Mock.Of<IMovieRepository>(),
                    NullLogger<LetterboxdWatchlistWriter>.Instance),
                watchedWriter,
                _watchlist),
            new LetterboxdDepartures(_watchlist, _watched),
            Journal(),
            new LetterboxdLinkedCounter(_users, _watchlist, _watched),
            _clock,
            NullLogger<LetterboxdImportStepRunner>.Instance);
    }

    private static WatchlistItem ToItem(string userId, AddWatchlistItemRequest request) => new()
    {
        UserId = userId,
        TmdbId = request.TmdbId,
        MediaType = request.MediaType,
        Title = request.Title,
        Year = request.Year,
        LetterboxdSlug = request.LetterboxdSlug
    };

    private Task<bool> GivenOnWatchlistAsync(int id, string? slug) =>
        _watchlist.AddAsync(new WatchlistItem { UserId = _user.Id, TmdbId = id, Title = $"Film {id}", LetterboxdSlug = slug });

    private Task<WatchedTitle> GivenWatchedAsync(int id, string? slug, int? rating = null) =>
        _watched.AddIfAbsentAsync(new WatchedTitle
        {
            OwnerId = _user.Id,
            TmdbId = id,
            Title = $"Film {id}",
            Origin = WatchedOrigin.Letterboxd,
            LetterboxdSlug = slug,
            Rating = rating
        });

    private async Task StartSyncAsync(bool automatic = false)
    {
        var started = await SyncStarter().HandleAsync(_user.Id, automatic);
        Assert.False(started.Skipped);
    }

    private async Task RunNextStepAsync()
    {
        var next = _dispatcher.Waiting.Dequeue();
        _clock.Advance(next.Delay);
        Assert.Equal(LetterboxdStepVerdict.Settled, await Runner().RunAsync(next.ImportId, next.Step));
    }

    private async Task<LetterboxdImportResponse> RunToTheEndAsync(LetterboxdImportKind kind = LetterboxdImportKind.Sync)
    {
        while (_dispatcher.Waiting.Count > 0)
            await RunNextStepAsync();
        return await ProgressAsync(kind);
    }

    private Task<LetterboxdImportsResponse> ImportsAsync() =>
        new GetLetterboxdImportsHandler(_imports, _watched, _clock).HandleAsync(_user.Id);

    private async Task<LetterboxdImportResponse> ProgressAsync(LetterboxdImportKind kind = LetterboxdImportKind.Sync)
    {
        var imports = await ImportsAsync();
        var import = kind == LetterboxdImportKind.Sync ? imports.Sync : imports.Export;
        Assert.NotNull(import);
        return import;
    }

    private static LetterboxdListSyncResponse ListOf(LetterboxdImportResponse import, LetterboxdImportTarget target) =>
        import.Lists.Single(list => list.Target == target);

    private async Task<IReadOnlyList<int>> WatchlistIdsAsync() =>
        [.. (await _watchlist.ListByUserIdAsync(_user.Id)).Select(item => item.TmdbId).Order()];

    private async Task<IReadOnlyList<int>> WatchedIdsAsync() =>
        [.. (await _watched.ListByOwnerAsync(_user.Id)).Select(title => title.TmdbId).Order()];

    [Fact]
    public async Task StartingASync_AnswersBeforeLetterboxdIsRead()
    {
        await GivenUserAsync();

        await StartSyncAsync();

        var import = await ProgressAsync();
        Assert.Equal(LetterboxdImportStatus.Running, import.Status);
        Assert.Equal(LetterboxdImportPhase.Reading, import.Phase);
        Assert.Equal(new Dispatch(import.Id, 1, TimeSpan.Zero), Assert.Single(_dispatcher.All));
        _letterboxd.Verify(l => l.GetWatchlistAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()), Times.Never);
    }

    [Fact]
    public async Task ASync_AddsBothLists_AndReportsThem()
    {
        await GivenUserAsync();
        GivenOnLetterboxd(Complete(Film(1), Film(2), Film(3)), Complete(Film(4, rating: 8), Film(5)));
        _unknownTitles.Add("Film 2");
        _ambiguousTitles.Add("Film 5");

        await StartSyncAsync();
        var import = await RunToTheEndAsync();

        Assert.Equal(LetterboxdImportStatus.Succeeded, import.Status);
        Assert.Equal((5, 5), (import.Done, import.Total));
        var watchlist = ListOf(import, LetterboxdImportTarget.Watchlist);
        Assert.Equal((2, 3), (watchlist.Added, watchlist.TotalOnLetterboxd));
        Assert.Equal(["Film 2 (2001)"], watchlist.UnmatchedTitles);
        var watched = ListOf(import, LetterboxdImportTarget.Watched);
        Assert.Equal(1, watched.Added);
        Assert.Equal((5, "film-5"), (watched.PendingChoices.Single().RowIndex, watched.PendingChoices.Single().LetterboxdSlug));
        Assert.Equal([1, 3], await WatchlistIdsAsync());
        Assert.Equal([4], await WatchedIdsAsync());
        var user = (await _users.GetByIdAsync(_user.Id))!;
        Assert.Null(LetterboxdListStatus.LastErrorOf(user));
        Assert.Equal((1, 2, 1), (user.LetterboxdPendingReconciliationCount, user.LetterboxdWatchlistCount, user.LetterboxdWatchedCount));
        _usage.Verify(u => u.RecordAsync(It.IsAny<UsageCount>(), It.IsAny<CancellationToken>()), Times.Once);
    }

    [Fact]
    public async Task ASync_MoreThanThreeHundredNewFilms_AreAllImportedInOneGo()
    {
        await GivenUserAsync(syncWatched: false);
        GivenOnLetterboxd(Complete(Enumerable.Range(1, 1_000).Select(id => Film(id))));

        await StartSyncAsync();
        var import = await RunToTheEndAsync();

        Assert.Equal((1_000, 0), (ListOf(import, LetterboxdImportTarget.Watchlist).Added, ListOf(import, LetterboxdImportTarget.Watchlist).TotalTruncated));
    }

    [Fact]
    public async Task ALongImport_IsCutIntoSteps_AndSaysHowFarItWent()
    {
        await GivenUserAsync(syncWatched: false);
        GivenOnLetterboxd(Complete(Enumerable.Range(1, 100).Select(id => Film(id))));
        _onSearch = () => _clock.Advance(TimeSpan.FromSeconds(1));

        await StartSyncAsync();
        await RunNextStepAsync();
        var queued = await ProgressAsync();
        await RunNextStepAsync();
        var midway = await ProgressAsync();
        var finished = await RunToTheEndAsync();

        Assert.Equal((LetterboxdImportPhase.Importing, 0, 100), (queued.Phase, queued.Done, queued.Total));
        Assert.Equal((LetterboxdImportStatus.Running, 40, 100), (midway.Status, midway.Done, midway.Total));
        Assert.Equal((LetterboxdImportStatus.Succeeded, 100), (finished.Status, finished.Done));
        Assert.Equal([1, 2, 3, 4], _dispatcher.All.Select(dispatch => dispatch.Step));
        Assert.Equal(100, (await WatchlistIdsAsync()).Count);
    }

    [Fact]
    public async Task ARunCutInTheMiddle_IsTakenUpAgainWhereItWas_OnceItsLeaseEnds()
    {
        await GivenUserAsync(syncWatched: false);
        GivenOnLetterboxd(Complete(Enumerable.Range(1, 60).Select(id => Film(id))));
        await StartSyncAsync();
        await RunNextStepAsync();
        var step = _dispatcher.Waiting.Dequeue();
        var searches = 0;
        _onSearch = () =>
        {
            if (Interlocked.Increment(ref searches) > 30)
                throw new InvalidOperationException("the instance stops");
        };
        await Assert.ThrowsAnyAsync<Exception>(() => Runner().RunAsync(step.ImportId, step.Step));
        Assert.Equal(20, (await ProgressAsync()).Done);

        var searchesAfterTheCut = 0;
        _onSearch = () => Interlocked.Increment(ref searchesAfterTheCut);
        Assert.Equal(LetterboxdStepVerdict.HeldByAnotherRun, await Runner().RunAsync(step.ImportId, step.Step));
        Assert.Equal(0, searchesAfterTheCut);
        _clock.Advance(LetterboxdImportStepRunner.BatchLease);
        Assert.Equal(LetterboxdStepVerdict.Settled, await Runner().RunAsync(step.ImportId, step.Step));

        var import = await ProgressAsync();
        Assert.Equal((LetterboxdImportStatus.Succeeded, 60), (import.Status, import.Done));
        Assert.Equal(60, ListOf(import, LetterboxdImportTarget.Watchlist).Added);
        Assert.Equal(40, searchesAfterTheCut);
    }

    [Fact]
    public async Task AStepDeliveredTwice_OnlySendsTheCurrentStepAgain()
    {
        await GivenUserAsync(syncWatched: false);
        GivenOnLetterboxd(Complete(Film(1)));
        await StartSyncAsync();
        var first = _dispatcher.Waiting.Peek();
        await RunNextStepAsync();

        Assert.Equal(LetterboxdStepVerdict.Settled, await Runner().RunAsync(first.ImportId, first.Step));

        Assert.Equal([1, 2, 2], _dispatcher.All.Select(dispatch => dispatch.Step));
        await RunToTheEndAsync();
        Assert.Equal([1], await WatchlistIdsAsync());
        Assert.Equal(LetterboxdStepVerdict.Settled, await Runner().RunAsync(first.ImportId, 2));
        Assert.Equal(LetterboxdStepVerdict.Settled, await Runner().RunAsync("unknown", 1));
        Assert.Equal(3, _dispatcher.All.Count);
    }

    [Fact]
    public async Task TheCatalogStopsAnswering_TheImportWaits_ThenGoesOnWhereItWas()
    {
        await GivenUserAsync(syncWatched: false);
        GivenOnLetterboxd(Complete(Enumerable.Range(1, 40).Select(id => Film(id))));
        await StartSyncAsync();
        await RunNextStepAsync();
        _catalogDown = title => TmdbIdOf(title) > 20;

        await RunNextStepAsync();

        var waiting = await ProgressAsync();
        Assert.Equal((LetterboxdImportStatus.Waiting, 20, 40), (waiting.Status, waiting.Done, waiting.Total));
        Assert.Equal(LetterboxdImportStepRunner.RetryDelays[0], _dispatcher.Waiting.Peek().Delay);
        _catalogDown = _ => false;
        var import = await RunToTheEndAsync();
        Assert.Equal((LetterboxdImportStatus.Succeeded, 40), (import.Status, import.Done));
        Assert.Empty(ListOf(import, LetterboxdImportTarget.Watchlist).UnmatchedTitles);
    }

    [Fact]
    public async Task OneTitleTheCatalogKeepsRefusing_DoesNotHoldTheOthers()
    {
        await GivenUserAsync(syncWatched: false);
        GivenOnLetterboxd(Complete(Film(1), Film(2), Film(3)));
        _catalogDown = title => title == "Film 2";

        await StartSyncAsync();
        var import = await RunToTheEndAsync();

        Assert.Equal(LetterboxdImportStatus.Succeeded, import.Status);
        Assert.Equal(["Film 2 (2001)"], ListOf(import, LetterboxdImportTarget.Watchlist).UnmatchedTitles);
        Assert.Equal([1, 3], await WatchlistIdsAsync());
    }

    [Fact]
    public async Task TheCatalogNeverComesBack_TheImportFails_AndKeepsWhatWasAdded()
    {
        await GivenUserAsync(syncWatched: false);
        GivenOnLetterboxd(Complete(Enumerable.Range(1, 40).Select(id => Film(id))));
        _catalogDown = title => TmdbIdOf(title) > 20;

        await StartSyncAsync();
        var import = await RunToTheEndAsync();

        Assert.Equal((LetterboxdImportStatus.Failed, ErrorCodes.LetterboxdSyncUnavailable), (import.Status, import.Error));
        Assert.Equal(LetterboxdImportStepRunner.RetryDelays, _dispatcher.All.Select(dispatch => dispatch.Delay).Where(delay => delay > TimeSpan.Zero));
        Assert.Equal(20, (await WatchlistIdsAsync()).Count);
        Assert.Equal(ErrorCodes.LetterboxdSyncUnavailable, LetterboxdListStatus.LastErrorOf((await _users.GetByIdAsync(_user.Id))!));
    }

    [Fact]
    public async Task LetterboxdDoesNotAnswer_TheReadingIsTriedAgainLater()
    {
        await GivenUserAsync(syncWatched: false);
        GivenOnLetterboxd(LetterboxdFilmsSnapshot.Failed(mayAnswerLater: true));
        await StartSyncAsync();
        await RunNextStepAsync();
        Assert.Equal((LetterboxdImportStatus.Waiting, LetterboxdImportPhase.Reading), ((await ProgressAsync()).Status, (await ProgressAsync()).Phase));

        GivenOnLetterboxd(Complete(Film(1)));
        var import = await RunToTheEndAsync();

        Assert.Equal(LetterboxdImportStatus.Succeeded, import.Status);
    }

    [Fact]
    public async Task AProfileLetterboxdRefuses_FailsAtOnce_WithTheErrorOfItsList()
    {
        await GivenUserAsync(syncWatched: false);
        GivenOnLetterboxd(LetterboxdFilmsSnapshot.Failed());

        await StartSyncAsync();
        var import = await RunToTheEndAsync();

        Assert.Equal((LetterboxdImportStatus.Failed, ErrorCodes.LetterboxdWatchlistIncomplete), (import.Status, import.Error));
        Assert.Single(_dispatcher.All);
        Assert.Equal(ErrorCodes.LetterboxdWatchlistIncomplete, LetterboxdListStatus.LastErrorOf((await _users.GetByIdAsync(_user.Id))!));
    }

    [Fact]
    public async Task OneListRefused_TheOtherIsImported()
    {
        await GivenUserAsync();
        GivenOnLetterboxd(Complete(Film(1)), LetterboxdFilmsSnapshot.Failed());

        await StartSyncAsync();
        var import = await RunToTheEndAsync();

        Assert.Equal(LetterboxdImportStatus.Succeeded, import.Status);
        Assert.Equal(ErrorCodes.LetterboxdWatchedIncomplete, ListOf(import, LetterboxdImportTarget.Watched).Error);
        Assert.Equal([1], await WatchlistIdsAsync());
        Assert.Equal(ErrorCodes.LetterboxdWatchedIncomplete, LetterboxdListStatus.LastErrorOf((await _users.GetByIdAsync(_user.Id))!));
    }

    [Fact]
    public async Task FilmsThatLeftLetterboxd_LeaveTheLists_ButARenamedFilmStays()
    {
        await GivenUserAsync();
        await GivenOnWatchlistAsync(1, "film-1");
        await GivenOnWatchlistAsync(2, "old-name-of-film-2");
        await GivenOnWatchlistAsync(3, "gone");
        await GivenOnWatchlistAsync(4, slug: null);
        await GivenWatchedAsync(5, "film-5");
        await GivenWatchedAsync(6, "gone-too");
        GivenOnLetterboxd(Complete(Film(1), Film(2)), Complete(Film(5, rating: 9)));

        await StartSyncAsync();
        var import = await RunToTheEndAsync();

        Assert.Equal([1, 2, 4], await WatchlistIdsAsync());
        var kept = Assert.Single(await _watched.ListByOwnerAsync(_user.Id));
        Assert.Equal((5, (int?)9), (kept.TmdbId, kept.Rating));
        Assert.Equal(1, ListOf(import, LetterboxdImportTarget.Watchlist).Removed);
        Assert.Equal(1, ListOf(import, LetterboxdImportTarget.Watched).Removed);
    }

    [Fact]
    public async Task APartialRead_RemovesNothing()
    {
        await GivenUserAsync();
        await GivenWatchedAsync(6, "older-than-the-diary");
        GivenOnLetterboxd(LetterboxdFilmsSnapshot.Failed(), LetterboxdFilmsSnapshot.WithoutCounter([Film(5)]));

        await StartSyncAsync();
        await RunToTheEndAsync();

        Assert.Equal([5, 6], await WatchedIdsAsync());
    }

    [Theory]
    [InlineData(false)]
    [InlineData(true)]
    public async Task ASync_SaysWhetherTheWatchedFilmsAreOnlyTheLastOnes(bool diaryAlone)
    {
        await GivenUserAsync();
        GivenOnLetterboxd(Complete(Film(1)), diaryAlone ? LetterboxdFilmsSnapshot.WithoutCounter([Film(5)]) : Complete(Film(5)));

        await StartSyncAsync();
        var import = await RunToTheEndAsync();

        Assert.False(ListOf(import, LetterboxdImportTarget.Watchlist).Partial);
        Assert.Equal(diaryAlone, ListOf(import, LetterboxdImportTarget.Watched).Partial);
    }

    [Fact]
    public async Task AFileOfWatchedFilms_IsKnownAsImported_AndSoAreTheOnesFromBeforeTheBackgroundImport()
    {
        await GivenUserAsync();
        await GivenWatchedAsync(3, "film-3");
        Assert.False((await ImportsAsync()).WatchedFileImported);

        var start = new StartLetterboxdExportImportHandler(_users, Starter(), _clock);
        await start.HandleAsync(_user.Id, new LetterboxdExportStartRequest { Watchlist = [ExportedFilm(4)] });
        await RunToTheEndAsync(LetterboxdImportKind.Export);
        Assert.False((await ImportsAsync()).WatchedFileImported);

        await start.HandleAsync(_user.Id, new LetterboxdExportStartRequest { Watched = [ExportedFilm(3)] });
        Assert.False((await ImportsAsync()).WatchedFileImported);
        await RunToTheEndAsync(LetterboxdImportKind.Export);
        Assert.True((await ImportsAsync()).WatchedFileImported);

        await _imports.DeleteByUserIdAsync(_user.Id);
        Assert.False((await ImportsAsync()).WatchedFileImported);
        await GivenWatchedAsync(8, slug: null);
        Assert.True((await ImportsAsync()).WatchedFileImported);
    }

    private static LetterboxdExportFilmRequest ExportedFilm(int id) => new() { Title = $"Film {id}", Year = "2001" };

    [Fact]
    public async Task AWatchedFilm_LeavesTheWatchlist_UnlessLetterboxdStillHasItThere()
    {
        await GivenUserAsync();
        await GivenOnWatchlistAsync(1, "film-1");
        await GivenOnWatchlistAsync(2, slug: null);
        GivenOnLetterboxd(Complete(Film(1)), Complete(Film(1), Film(2)));

        await StartSyncAsync();
        var import = await RunToTheEndAsync();

        Assert.Equal([1], await WatchlistIdsAsync());
        Assert.Equal([1, 2], await WatchedIdsAsync());
        Assert.Equal(1, ListOf(import, LetterboxdImportTarget.Watchlist).Removed);
    }

    [Fact]
    public async Task AnotherUsernameMeanwhile_StopsTheImport()
    {
        await GivenUserAsync(syncWatched: false);
        GivenOnLetterboxd(Complete(Film(1)));
        await StartSyncAsync();
        await RunNextStepAsync();
        await _users.UpdateAsync((await _users.GetByIdAsync(_user.Id))! with { LetterboxdUsername = "someone-else" });

        var import = await RunToTheEndAsync();

        Assert.Equal(LetterboxdImportStatus.Stopped, import.Status);
        Assert.Empty(await WatchlistIdsAsync());
    }

    [Theory]
    [InlineData(true, 1)]
    [InlineData(false, 0)]
    public async Task OnlyAnAutomaticSync_NotifiesTheChoicesLeft(bool automatic, int expected)
    {
        await GivenUserAsync(syncWatched: false);
        _ambiguousTitles.Add("Film 1");
        GivenOnLetterboxd(Complete(Film(1)));

        await StartSyncAsync(automatic);
        var import = await RunToTheEndAsync();

        Assert.Equal(automatic, import.Automatic);
        var notifications = await _notifications.ListByUserIdAsync(_user.Id, 10);
        Assert.Equal(expected, notifications.Count(each => each.Type == UserNotificationType.LetterboxdReconciliationPending));
    }

    [Fact]
    public async Task AnExport_ImportsBothLists_WithRatingsAndDates()
    {
        await GivenUserAsync();
        await GivenWatchedAsync(3, slug: null);
        _ambiguousTitles.Add("Film 5");
        var request = new LetterboxdExportStartRequest
        {
            Watched =
            [
                new LetterboxdExportFilmRequest { Title = "Film 2", Year = "2001", Rating = 7, WatchedOn = new DateOnly(2020, 5, 4) },
                new LetterboxdExportFilmRequest { Title = "Film 3", Year = "2001" }
            ],
            Watchlist =
            [
                new LetterboxdExportFilmRequest { Title = "Film 4", Year = "2001", Rating = 5 },
                new LetterboxdExportFilmRequest { Title = "Film 5", Year = "2001" }
            ]
        };

        await new StartLetterboxdExportImportHandler(_users, Starter(), _clock).HandleAsync(_user.Id, request);
        var import = await RunToTheEndAsync(LetterboxdImportKind.Export);

        Assert.Equal((LetterboxdImportStatus.Succeeded, 4), (import.Status, import.Done));
        var watched = ListOf(import, LetterboxdImportTarget.Watched);
        Assert.Equal((1, 1, 2), (watched.Added, watched.AlreadyPresent, watched.TotalOnLetterboxd));
        var watchlist = ListOf(import, LetterboxdImportTarget.Watchlist);
        Assert.Equal((1, 4), (watchlist.Added, watchlist.PendingChoices.Single().RowIndex));
        var film = (await _watched.GetAsync(_user.Id, 2, MovieMediaType.Movie))!;
        Assert.Equal((7, new DateOnly(2020, 5, 4)), (film.Rating, DateOnly.FromDateTime(film.WatchedAt.UtcDateTime)));
        Assert.Empty((await _users.GetByIdAsync(_user.Id))!.LetterboxdListSyncs);
        await Assert.ThrowsAsync<NotFoundException>(() =>
            new StartLetterboxdExportImportHandler(_users, Starter(), _clock).HandleAsync("nobody", request));
    }

    [Fact]
    public async Task AnExportWhileOneRuns_IsRefused_AndAnEmptyOneToo()
    {
        await GivenUserAsync();
        var handler = new StartLetterboxdExportImportHandler(_users, Starter(), _clock);
        var request = new LetterboxdExportStartRequest { Watched = [new LetterboxdExportFilmRequest { Title = "Film 2" }] };
        await handler.HandleAsync(_user.Id, request);

        var refused = await Assert.ThrowsAsync<ConflictException>(() => handler.HandleAsync(_user.Id, request));
        var empty = await Assert.ThrowsAsync<BadRequestException>(() => handler.HandleAsync(_user.Id, new LetterboxdExportStartRequest()));

        Assert.Equal(ErrorCodes.LetterboxdImportRunning, refused.Reason);
        Assert.Equal(ErrorCodes.LetterboxdExportEmpty, empty.Reason);
    }

    [Fact]
    public async Task ASyncStartedTwice_GivesTheRunningImport()
    {
        await GivenUserAsync();
        var first = await SyncStarter().HandleAsync(_user.Id, automatic: false);

        var second = await SyncStarter().HandleAsync(_user.Id, automatic: true);

        Assert.Equal(first.Import!.Id, second.Import!.Id);
        Assert.Single(_dispatcher.All);
    }

    [Fact]
    public async Task ASyncAlreadyDoneToday_IsSkipped()
    {
        await GivenUserAsync();
        await StartSyncAsync();
        await RunToTheEndAsync();

        var again = await SyncStarter().HandleAsync(_user.Id, automatic: true);

        Assert.True(again.Skipped);
        Assert.Null(again.Import);
    }

    [Fact]
    public async Task AnImportNobodyTookUp_IsSaidFailed_AndCanBeStartedAgain()
    {
        await GivenUserAsync();
        await StartSyncAsync();
        _clock.Advance(LetterboxdImportStarter.AbandonedAfter);

        var abandoned = await ProgressAsync();
        await StartSyncAsync();

        Assert.Equal((LetterboxdImportStatus.Failed, ErrorCodes.LetterboxdSyncUnavailable), (abandoned.Status, abandoned.Error));
        Assert.Equal(LetterboxdImportStatus.Running, (await ProgressAsync()).Status);
    }

    [Fact]
    public async Task AQueueThatDoesNotAnswer_LeavesNoImportBehind()
    {
        await GivenUserAsync();
        var dispatcher = new Mock<ILetterboxdImportDispatcher>();
        dispatcher
            .Setup(d => d.DispatchAsync(It.IsAny<string>(), It.IsAny<int>(), It.IsAny<TimeSpan>(), It.IsAny<CancellationToken>()))
            .ThrowsAsync(new HttpRequestException("down"));
        var starter = new LetterboxdImportStarter(_imports, dispatcher.Object, _clock, NullLogger<LetterboxdImportStarter>.Instance);

        await Assert.ThrowsAsync<ServiceUnavailableException>(() =>
            new StartLetterboxdExportImportHandler(_users, starter, _clock).HandleAsync(
                _user.Id,
                new LetterboxdExportStartRequest { Watched = [new LetterboxdExportFilmRequest { Title = "Film 2" }] }));

        Assert.Empty(await _imports.ListProgressByUserIdAsync(_user.Id));
    }
}
