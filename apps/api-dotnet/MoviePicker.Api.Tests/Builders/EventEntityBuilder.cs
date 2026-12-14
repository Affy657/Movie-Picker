using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Tests.Builders;

public sealed class EventEntityBuilder
{
    private string _id = "evt-1";
    private string _title = "Soirée test";
    private string _slug = "soiree-test";
    private string _date = TestDates.Upcoming;
    private string _time = "20:00";
    private DateTimeOffset? _closedAt;
    private EventConfig _config = new();

    public EventEntityBuilder WithId(string id)
    {
        _id = id;
        return this;
    }

    public EventEntityBuilder WithSlug(string slug)
    {
        _slug = slug;
        return this;
    }

    public EventEntityBuilder WithTitle(string title)
    {
        _title = title;
        return this;
    }

    public EventEntityBuilder WithSchedule(string date, string time)
    {
        _date = date;
        _time = time;
        return this;
    }

    public EventEntityBuilder WithConfig(EventConfig config)
    {
        _config = config;
        return this;
    }

    public EventEntityBuilder Closed()
    {
        _closedAt = DateTimeOffset.UtcNow;
        return this;
    }

    public Event Build()
    {
        var now = DateTimeOffset.UtcNow;
        return new Event
        {
            Id = _id,
            Title = _title,
            Slug = _slug,
            Date = _date,
            Time = _time,
            Config = _config,
            ClosedAt = _closedAt,
            Winners = [],
            CreatedAt = now,
            UpdatedAt = now,
        };
    }
}
