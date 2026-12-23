using System.Text;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.LetterboxdImport;
using MoviePicker.Api.Application.UseCases.MovieLists;
using MoviePicker.Api.Application.UseCases.Watchlist;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.UseCases.MovieLists;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.LetterboxdImport;

public sealed class LetterboxdExportHandlersTests
{
    private static readonly DateOnly WatchedOn = new(2026, 11, 12);

    private readonly Mock<ITmdbMovieSearch> _tmdb = new();
    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryWatchlistRepository _watchlist = new();
    private readonly InMemoryWatchedTitleRepository _watched = new();

    public LetterboxdExportHandlersTests()
    {
        GivenInTheCatalog("Dune", Item(438631, "Dune"));
        GivenInTheCatalog("Solaris", Item(593, "Solaris"), Item(2103, "Solaris"));
        GivenInTheCatalog("Un inconnu");
    }

    private static TmdbSearchItem Item(int id, string title) => new(id, MovieMediaType.Movie, title, "2021", null);

    private void GivenInTheCatalog(string title, params TmdbSearchItem[] items) =>
        _tmdb
            .Setup(t => t.SearchTitlesAsync(
                title, true, It.IsAny<CatalogLanguage>(), It.IsAny<int?>(), It.IsAny<int?>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync(items);

    private ImportLetterboxdExportHandler Importer()
    {
        var clock = new SteppingClock(new DateTimeOffset(2026, 12, 23, 10, 0, 0, TimeSpan.Zero));
        var facts = new MovieListItemFactory(Mock.Of<IPosterImageStore>(), _tmdb.Object, NullLogger<MovieListItemFactory>.Instance);
        return new ImportLetterboxdExportHandler(
            _tmdb.Object,
            new LetterboxdSelectionsWriter(
                _watchlist,
                Mock.Of<IAddToWatchlistHandler>(),
                new LetterboxdWatchedWriter(_watched, _watchlist, _users, facts, clock)),
            new LetterboxdLinkedCounter(_users, _watchlist, _watched),
            _users);
    }

    private static LetterboxdExportRowRequest Row(int index, string title) => new()
    {
        RowIndex = index,
        Title = $" {title} ",
        Year = "2021",
        Rating = 9,
        WatchedOn = WatchedOn
    };

    [Fact]
    public void Read_CsvOfWatchedFilms_GivesThemBack()
    {
        var csv = "Date,Name,Year,Letterboxd URI\n2026-11-12,Dune,2021,https://boxd.it/a\n";

        var export = new ReadLetterboxdExportHandler().Handle(new LetterboxdExportReadRequest
        {
            Files = [new LetterboxdExportFileRequest { Name = "watched.csv", Base64Content = Convert.ToBase64String(Encoding.UTF8.GetBytes(csv)) }]
        });

        var film = Assert.Single(export.Watched);
        Assert.Equal(("Dune", "2021"), (film.Title, film.Year));
        Assert.Empty(export.Watchlist);
    }

    [Fact]
    public void Read_ContentThatIsNotBase64_IsRefused()
    {
        var request = new LetterboxdExportReadRequest
        {
            Files = [new LetterboxdExportFileRequest { Name = "watched.csv", Base64Content = "###" }]
        };

        Assert.ThrowsAny<BadRequestException>(() => new ReadLetterboxdExportHandler().Handle(request));
    }

    [Fact]
    public async Task Import_WatchedRows_AddsTheSureOneAndReportsTheOthers()
    {
        var user = await _users.AddAsync(new User { Email = "a@b.c", Handle = "neo" });

        var response = await Importer().HandleAsync(user.Id, new LetterboxdExportImportRequest
        {
            Target = LetterboxdImportTarget.Watched,
            Rows = [Row(1, "Dune"), Row(2, "Solaris"), Row(3, "Un inconnu")]
        });

        Assert.Equal(1, response.Added);
        Assert.Equal(2, Assert.Single(response.PendingChoices).RowIndex);
        Assert.Contains("Un inconnu", Assert.Single(response.UnmatchedTitles), StringComparison.Ordinal);
        Assert.NotNull(await _watched.GetAsync(user.Id, 438631, MovieMediaType.Movie));
    }

    [Fact]
    public async Task Import_TooManyRows_IsRefusedBeforeAnySearch()
    {
        var request = new LetterboxdExportImportRequest
        {
            Rows = [.. Enumerable.Range(1, LetterboxdExportImportRequest.MaxRows + 1).Select(index => Row(index, "Dune"))]
        };

        await Assert.ThrowsAnyAsync<BadRequestException>(() => Importer().HandleAsync("u1", request));
        _tmdb.VerifyNoOtherCalls();
    }
}
