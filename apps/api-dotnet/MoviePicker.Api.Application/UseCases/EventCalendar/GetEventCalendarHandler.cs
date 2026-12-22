using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.EventCalendar;

public sealed class GetEventCalendarHandler : IGetEventCalendarHandler
{
    private static readonly TimeSpan NightLength = TimeSpan.FromHours(2);

    private readonly IEventRepository _events;
    private readonly MoviePickerOptions _options;
    private readonly TimeProvider _clock;

    public GetEventCalendarHandler(IEventRepository events, IOptions<MoviePickerOptions> options, TimeProvider clock)
    {
        _events = events;
        _options = options.Value;
        _clock = clock;
    }

    public async Task<EventCalendarFile> HandleAsync(string slug, CancellationToken ct = default)
    {
        var evt = await _events.GetBySlugAsync(slug, ct) ?? throw Errors.EventNotFound();
        if (!EventSchedule.TryGetStartUtc(evt.Date, evt.Time, out var start))
            throw Errors.EventNotFound();

        var url = _options.ResolvedWebBaseUrl() + FrontRoutes.EventDetail(evt.Slug);
        var content = IcsDocument.Event(new IcsEvent(
            Uid: $"{evt.Slug}@movie-picker",
            Title: evt.Title,
            Description: ServerCopy.Calendar.Description(url),
            Url: url,
            Start: start,
            End: start + NightLength,
            Stamp: _clock.GetUtcNow()));
        return new EventCalendarFile(content, IcsDocument.FileName(evt.Title));
    }
}
