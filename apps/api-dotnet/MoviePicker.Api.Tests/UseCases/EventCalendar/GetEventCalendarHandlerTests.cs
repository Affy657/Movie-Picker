using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.EventCalendar;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.EventCalendar;

public sealed class GetEventCalendarHandlerTests
{
    private readonly Mock<IEventRepository> _events = new();
    private readonly MovableClock _clock = new(new DateTimeOffset(2026, 12, 14, 17, 30, 5, TimeSpan.Zero));

    private GetEventCalendarHandler Handler() =>
        new(
            _events.Object,
            Options.Create(new MoviePickerOptions { PublicWebBaseUrl = "https://www.movie-picker.fr/" }),
            _clock);

    private void Night(Event evt) =>
        _events.Setup(r => r.GetBySlugAsync(evt.Slug, It.IsAny<CancellationToken>())).ReturnsAsync(evt);

    private static string[] Lines(EventCalendarFile file) => file.Content.Split("\r\n");

    [Fact]
    public async Task HandleAsync_DescribesTheNightAtItsParisStartForTwoHours()
    {
        Night(new EventEntityBuilder().WithSlug("abc").WithTitle("Soirée Heat").WithSchedule("2026-12-20", "21:00").Build());

        var file = await Handler().HandleAsync("abc");

        var lines = Lines(file);
        Assert.Equal("BEGIN:VCALENDAR", lines[0]);
        Assert.Contains("DTSTART:20261220T200000Z", lines);
        Assert.Contains("DTEND:20261220T220000Z", lines);
        Assert.Contains("DTSTAMP:20261214T173005Z", lines);
        Assert.Contains("SUMMARY:Soirée Heat", lines);
        Assert.Contains("UID:abc@movie-picker", lines);
        Assert.Contains("URL:https://www.movie-picker.fr/e/abc", lines);
        Assert.Equal("END:VCALENDAR", lines[^2]);
        Assert.Equal(string.Empty, lines[^1]);
        Assert.Equal("soiree-heat.ics", file.FileName);
    }

    [Fact]
    public async Task HandleAsync_EscapesTheTitleAndFoldsLongLines()
    {
        var title = "Heat, Collateral; et \\ le reste\n" + new string('x', 80);
        Night(new EventEntityBuilder().WithSlug("abc").WithTitle(title).WithSchedule("2026-12-20", "21:00").Build());

        var file = await Handler().HandleAsync("abc");

        Assert.Contains(@"SUMMARY:Heat\, Collateral\; et \\ le reste\n", file.Content);
        Assert.All(Lines(file), line => Assert.True(System.Text.Encoding.UTF8.GetByteCount(line) <= 75, line));
        Assert.Contains("\r\n x", file.Content);
    }

    [Fact]
    public async Task HandleAsync_UnknownNight_IsNotFound()
    {
        var ex = await Assert.ThrowsAsync<NotFoundException>(() => Handler().HandleAsync("missing"));

        Assert.Equal(ErrorCodes.EventNotFound, ex.Reason);
    }
}
