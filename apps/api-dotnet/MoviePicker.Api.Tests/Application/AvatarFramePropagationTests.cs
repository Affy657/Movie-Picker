using Moq;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.ListMyEvents;
using MoviePicker.Api.Application.UseCases.Shared;
using MoviePicker.Api.Domain.AvatarFrames;
using MoviePicker.Api.Domain.Entities;
using Xunit;

namespace MoviePicker.Api.Tests.Application;

public sealed class AvatarFramePropagationTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 12, 10, 0, 0, TimeSpan.Zero);

    private static readonly UserCard FramedCard =
        new("u-lea", "fox", "lea", IsProfilePublic: true, "Léa", AvatarFrame: AvatarFrame.Flame);

    private static readonly DisplayedPerson Framed = DisplayedPerson.From(FramedCard);

    [Fact]
    public void EveryPersonShownBesideAGroupOrAList_CarriesTheirFrame()
    {
        AvatarFrame?[] frames =
        [
            EligibleFollowItem.From(Framed, isAlreadyParticipant: false, isAlreadyInvited: false).AvatarFrame,
            FriendGroupPersonResponse.From(Framed).AvatarFrame,
            FriendGroupPendingInvitationResponse.From(Framed, Now).AvatarFrame,
            FriendGroupInvitableUserResponse.From(Framed).AvatarFrame,
            FriendGroupPreviewPersonResponse.From(Framed).AvatarFrame,
            MovieListPersonResponse.From(Framed).AvatarFrame,
            MovieListMemberResponse.From(Framed, isOwner: true, Now).AvatarFrame,
            MovieListPendingInvitationResponse.From(Framed, Now).AvatarFrame,
            MovieListInvitableUserResponse.From(Framed).AvatarFrame,
            MovieListInviterResponse.From(Framed).AvatarFrame,
            ListCreatorResponse.From(Framed).AvatarFrame,
            RemovedPersonResponse.From(FramedCard).AvatarFrame,
        ];

        Assert.All(frames, frame => Assert.Equal(AvatarFrame.Flame, frame));
    }

    [Fact]
    public void APopcornPlayer_CarriesTheirFrame()
    {
        var player = new User { Id = "u-lea", Handle = "lea", DisplayName = "Léa", AvatarId = "fox", AvatarFrame = AvatarFrame.Popcorn };

        Assert.Equal(AvatarFrame.Popcorn, PopcornPlayerResponse.From(player, "2026-12-07", isMe: false).AvatarFrame);
    }

    [Fact]
    public void MyEventPreviews_GiveTheFrameOfLinkedParticipantsOnly()
    {
        var previews = new MyEventPreviews(
            [],
            [
                new Participant { Id = "p1", EventId = "e1", Pseudo = "Léa", UserId = "u-lea", CreatedAt = Now },
                new Participant { Id = "p2", EventId = "e1", Pseudo = "Invité", CreatedAt = Now.AddMinutes(1) },
            ],
            [],
            [FramedCard]);

        Assert.Equal([AvatarFrame.Flame, null], previews.ParticipantsOf("e1").Select(p => p.AvatarFrame));
    }

    [Fact]
    public async Task ParticipantAvatars_GiveTheFrameOfLinkedParticipantsOnly()
    {
        var users = new Mock<IUserRepository>();
        users.Setup(u => u.ListCardsByIdsAsync(It.IsAny<IReadOnlyCollection<string>>(), It.IsAny<CancellationToken>()))
            .ReturnsAsync([FramedCard]);
        var linked = new Participant { Pseudo = "Léa", UserId = "u-lea" };
        var guest = new Participant { Pseudo = "Invité" };

        var avatars = await ParticipantAvatars.LoadAsync(users.Object, [linked, guest], CancellationToken.None);

        Assert.Equal((AvatarFrame?)AvatarFrame.Flame, avatars.FrameOf(linked));
        Assert.Null(avatars.FrameOf(guest));
    }
}
