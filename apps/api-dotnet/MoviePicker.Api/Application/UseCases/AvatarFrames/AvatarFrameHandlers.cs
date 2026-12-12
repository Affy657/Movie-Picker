using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.AvatarFrames;

public interface IGetAvatarFramesHandler
{
    Task<AvatarFramesResponse> HandleAsync(string userId, CancellationToken ct = default);
}

public interface ISetAvatarFrameHandler
{
    Task<UserProfileResponse> HandleAsync(string userId, SetAvatarFrameRequest request, CancellationToken ct = default);
}

public interface IRemoveAvatarFrameHandler
{
    Task<UserProfileResponse> HandleAsync(string userId, CancellationToken ct = default);
}

public sealed class GetAvatarFramesHandler : IGetAvatarFramesHandler
{
    private readonly IUserRepository _users;
    private readonly AvatarFrameMilestonesReader _milestones;

    public GetAvatarFramesHandler(IUserRepository users, AvatarFrameMilestonesReader milestones)
    {
        _users = users;
        _milestones = milestones;
    }

    public async Task<AvatarFramesResponse> HandleAsync(string userId, CancellationToken ct = default)
    {
        var user = await _users.GetByIdAsync(userId, ct) ?? throw Errors.UserNotFound();
        var milestones = await _milestones.ReadAsync(user, ct);
        return new AvatarFramesResponse
        {
            Selected = user.AvatarFrame,
            Frames = AvatarFrameRules.All
                .Select(frame => AvatarFrameRules.ProgressOf(frame, milestones))
                .Select(progress => new AvatarFrameItem
                {
                    Id = progress.Frame,
                    Unlocked = progress.IsUnlocked || progress.Frame == user.AvatarFrame,
                    Current = progress.Current,
                    Target = progress.Target
                })
                .ToList()
        };
    }
}

public sealed class SetAvatarFrameHandler : ISetAvatarFrameHandler
{
    private readonly IUserRepository _users;
    private readonly AvatarFrameMilestonesReader _milestones;
    private readonly IUnitOfWork _unitOfWork;
    private readonly TimeProvider _clock;

    public SetAvatarFrameHandler(IUserRepository users, AvatarFrameMilestonesReader milestones, IUnitOfWork unitOfWork, TimeProvider clock)
    {
        _users = users;
        _milestones = milestones;
        _unitOfWork = unitOfWork;
        _clock = clock;
    }

    public async Task<UserProfileResponse> HandleAsync(string userId, SetAvatarFrameRequest request, CancellationToken ct = default)
    {
        var frame = request.Frame ?? throw Errors.AvatarFrameLocked();
        var current = await _users.GetByIdAsync(userId, ct);
        if (current?.AvatarFrame != frame && !AvatarFrameRules.IsUnlocked(frame, await _milestones.ReadAsync(userId, ct)))
            throw Errors.AvatarFrameLocked();

        return UserProfileMapping.ToResponse(await AvatarFrameWriter.WriteAsync(_users, _unitOfWork, _clock, userId, frame, ct));
    }
}

public sealed class RemoveAvatarFrameHandler : IRemoveAvatarFrameHandler
{
    private readonly IUserRepository _users;
    private readonly IUnitOfWork _unitOfWork;
    private readonly TimeProvider _clock;

    public RemoveAvatarFrameHandler(IUserRepository users, IUnitOfWork unitOfWork, TimeProvider clock)
    {
        _users = users;
        _unitOfWork = unitOfWork;
        _clock = clock;
    }

    public async Task<UserProfileResponse> HandleAsync(string userId, CancellationToken ct = default) =>
        UserProfileMapping.ToResponse(await AvatarFrameWriter.WriteAsync(_users, _unitOfWork, _clock, userId, null, ct));
}

internal static class AvatarFrameWriter
{
    public static async Task<User> WriteAsync(
        IUserRepository users,
        IUnitOfWork unitOfWork,
        TimeProvider clock,
        string userId,
        AvatarFrame? frame,
        CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        User? saved = null;
        await unitOfWork.ExecuteAsync(
            async token =>
            {
                var current = await users.GetByIdAsync(userId, token) ?? throw Errors.UserNotFound();
                saved = current.AvatarFrame == frame
                    ? current
                    : await users.UpdateAsync(current with { AvatarFrame = frame, UpdatedAt = now }, token);
            },
            ct);
        return saved!;
    }
}
