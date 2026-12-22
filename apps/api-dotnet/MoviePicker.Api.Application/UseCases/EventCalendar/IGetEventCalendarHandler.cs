namespace MoviePicker.Api.Application.UseCases.EventCalendar;

public sealed record EventCalendarFile(string Content, string FileName);

public interface IGetEventCalendarHandler
{
    Task<EventCalendarFile> HandleAsync(string slug, CancellationToken ct = default);
}
