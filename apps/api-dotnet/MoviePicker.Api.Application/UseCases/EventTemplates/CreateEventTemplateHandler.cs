using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.EventTemplates;

public sealed class CreateEventTemplateHandler : ICreateEventTemplateHandler
{
    private readonly IUserRepository _users;
    private readonly TimeProvider _clock;
    private readonly IImposedThemeResolver _imposedThemes;

    public CreateEventTemplateHandler(IUserRepository users, TimeProvider clock, IImposedThemeResolver imposedThemes)
    {
        _users = users;
        _clock = clock;
        _imposedThemes = imposedThemes;
    }

    public async Task<EventTemplateResponse> HandleAsync(
        string userId,
        SaveEventTemplateRequest request,
        CancellationToken ct = default)
    {
        var user = await EventTemplatePolicy.RequireUserAsync(_users, userId, ct);

        var name = EventTemplatePolicy.NormalizeName(request.Name);
        EventTemplatePolicy.EnsureNameIsFree(user.EventTemplates, name, exceptTemplateId: null);

        var imposedTheme = await _imposedThemes.ResolveAsync(request.ImposedTheme, null, ct);
        var now = _clock.GetUtcNow();
        var created = new EventTemplate
        {
            Id = Guid.NewGuid().ToString("N"),
            Name = name,
            Config = EventTemplatePolicy.ToConfig(request, imposedTheme),
            CreatedAt = now
        };

        var added = await _users.AddEventTemplateAsync(user.Id, created, EventTemplate.MaxPerUser, now, ct);
        if (!added)
            throw Errors.EventTemplateLimitReached(EventTemplate.MaxPerUser);

        return EventTemplateResponse.FromTemplate(created);
    }
}
