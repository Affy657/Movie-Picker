using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using Moq;
using MoviePicker.Api.Application;
using MoviePicker.Api.Application.DTOs;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Admin;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Admin;
using MoviePicker.Api.Domain.Entities;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Domain.Moderation;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;
using MoviePicker.Api.Tests.Builders;
using Xunit;

namespace MoviePicker.Api.Tests.UseCases.Admin;

public sealed class AccountSuspensionHandlersTests
{
    private static readonly DateTimeOffset Now = new(2026, 12, 22, 10, 0, 0, TimeSpan.Zero);

    private readonly InMemoryUserRepository _users = new();
    private readonly InMemoryAdminAuditRepository _audit = new();
    private readonly RecordingUnitOfWork _unitOfWork = new();
    private readonly MovableClock _clock = new(Now);
    private readonly Mock<IAdminDirectory> _admins = new();
    private readonly Mock<IAuthSessionInvalidator> _sessions = new();
    private readonly Mock<IAssistantConnectionRepository> _assistantConnections = new();
    private readonly Mock<IAssistantAuthorizationRepository> _assistantAuthorizations = new();
    private readonly Mock<IEmailSender> _email = new();
    private readonly List<EmailMessage> _sent = [];
    private readonly List<string> _insideTheJournal = [];
    private readonly List<string> _afterTheJournal = [];
    private readonly MoviePickerOptions _options = new() { PublicWebBaseUrl = "https://www.movie-picker.fr" };

    private User _admin = null!;

    public AccountSuspensionHandlersTests()
    {
        _email.Setup(email => email.SendAsync(It.IsAny<EmailMessage>(), It.IsAny<CancellationToken>()))
            .Callback<EmailMessage, CancellationToken>((message, _) => _sent.Add(message))
            .Returns(Task.CompletedTask);
        _sessions.Setup(sessions => sessions.InvalidateAllForUserAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .Callback(() => Track("sessions"))
            .ReturnsAsync(2);
        _assistantConnections.Setup(connections => connections.DeleteByUserIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .Callback(() => Track("assistant connections"))
            .ReturnsAsync(1);
        _assistantAuthorizations.Setup(authorizations => authorizations.DeleteByUserIdAsync(It.IsAny<string>(), It.IsAny<CancellationToken>()))
            .Callback(() => Track("assistant authorizations"))
            .ReturnsAsync(1);
        _admins.Setup(admins => admins.IsAdmin(It.IsAny<string?>())).Returns<string?>(id => id == _admin?.Id);
    }

    private void Track(string what)
    {
        if (_unitOfWork.IsExecuting)
            _insideTheJournal.Add(what);
        else
            _afterTheJournal.Add(what);
    }

    private ModerationNotices Notices() =>
        new(_users, _email.Object, Options.Create(_options), NullLogger<ModerationNotices>.Instance);

    private SuspendAccountHandler Suspend() => new(
        _users,
        _admins.Object,
        new AdminAuditJournal(_audit, _unitOfWork, _clock, NullLogger<AdminAuditJournal>.Instance),
        _sessions.Object,
        _assistantConnections.Object,
        _assistantAuthorizations.Object,
        Notices(),
        _clock);

    private ReactivateAccountHandler Reactivate() => new(
        _users,
        new AdminAuditJournal(_audit, _unitOfWork, _clock, NullLogger<AdminAuditJournal>.Instance),
        Notices(),
        _clock);

    private async Task<User> MemberAsync(string name, Func<User, User>? change = null)
    {
        var member = new User { Email = $"{name}@example.test", DisplayName = name, Handle = name, CreatedAt = Now.AddDays(-30) };
        return await _users.AddAsync(change is null ? member : change(member));
    }

    private async Task<User> AdminAsync() => _admin = await MemberAsync("regie");

    private static AdminSuspendAccountRequest Because(string rule = ModerationRules.SpamOrBot, string? note = null) =>
        new() { Rule = rule, Note = note };

    [Fact]
    public async Task Suspend_MarksTheAccount_EndsItsSessionsAndAssistants_InTheJournalTransaction_ThenTellsIt()
    {
        var admin = await AdminAsync();
        var member = await MemberAsync("bot");

        await Suspend().HandleAsync(admin.Id, member.Id, Because(note: "200 accounts in an hour"));

        var stored = await _users.GetByIdAsync(member.Id);
        Assert.Equal(new AccountSuspension(Now, ModerationRule.SpamOrBot), stored!.Suspension);
        Assert.Equal(member.Version + 1, stored.Version);
        Assert.Equal(["assistant connections", "assistant authorizations", "sessions"], _insideTheJournal);
        var entry = Assert.Single(await _audit.ListOldestFirstAsync());
        Assert.Equal(
            (admin.Id, AdminActionNames.AccountSuspended, member.Id, "rule=spam_or_bot note=200 accounts in an hour"),
            (entry.ActorUserId, entry.Action, entry.TargetUserId, entry.Reason));
        var told = Assert.Single(_sent);
        Assert.Equal(("bot@example.test", ServerCopy.ModerationEmail.SuspendedSubject, ModerationNotices.AccountSuspendedTag), (told.ToEmail, told.Subject, told.Tag));
        Assert.Contains("22 décembre 2026", told.TextBody);
    }

    [Fact]
    public async Task Suspend_EndsSessionsAndAssistantsAgainOnceCommitted_ForASignInThatRacedTheTransaction()
    {
        var admin = await AdminAsync();
        var member = await MemberAsync("bot");

        await Suspend().HandleAsync(admin.Id, member.Id, Because());

        Assert.Equal(["sessions", "assistant connections"], _afterTheJournal);
        _sessions.Verify(sessions => sessions.InvalidateAllForUserAsync(member.Id, It.IsAny<CancellationToken>()), Times.Exactly(2));
        _assistantConnections.Verify(connections => connections.DeleteByUserIdAsync(member.Id, It.IsAny<CancellationToken>()), Times.Exactly(2));
    }

    [Fact]
    public async Task Suspend_OwnAccount_IsRefused()
    {
        var admin = await AdminAsync();

        var refused = await Assert.ThrowsAsync<ForbiddenException>(() => Suspend().HandleAsync(admin.Id, admin.Id, Because()));

        Assert.Equal(ErrorCodes.CannotSuspendSelf, refused.Reason);
    }

    [Fact]
    public async Task Suspend_AnotherAdministrator_IsRefused()
    {
        await AdminAsync();
        var other = await MemberAsync("other");
        _admins.Setup(admins => admins.IsAdmin(other.Id)).Returns(true);

        var refused = await Assert.ThrowsAsync<ForbiddenException>(() => Suspend().HandleAsync(_admin.Id, other.Id, Because()));

        Assert.Equal(ErrorCodes.CannotSuspendAdmin, refused.Reason);
        Assert.Null((await _users.GetByIdAsync(other.Id))!.Suspension);
    }

    [Fact]
    public async Task Suspend_Guest_IsRefused()
    {
        var admin = await AdminAsync();
        var guest = await MemberAsync("guest", user => user with { Email = string.Empty, GuestExpiresAt = Now.AddDays(90) });

        var refused = await Assert.ThrowsAsync<ForbiddenException>(() => Suspend().HandleAsync(admin.Id, guest.Id, Because()));

        Assert.Equal(ErrorCodes.CannotSuspendGuest, refused.Reason);
    }

    [Fact]
    public async Task Suspend_AlreadySuspended_IsAConflict_AndJournalsNothing()
    {
        var admin = await AdminAsync();
        var member = await MemberAsync("bot", user => user with { Suspension = new AccountSuspension(Now.AddDays(-1), ModerationRule.Illegal) });

        var refused = await Assert.ThrowsAsync<ConflictException>(() => Suspend().HandleAsync(admin.Id, member.Id, Because()));

        Assert.Equal(ErrorCodes.AccountAlreadySuspended, refused.Reason);
        Assert.Empty(await _audit.ListOldestFirstAsync());
        Assert.Empty(_sent);
    }

    [Fact]
    public async Task Suspend_UnknownAccount_IsNotFound()
    {
        var admin = await AdminAsync();

        var refused = await Assert.ThrowsAsync<NotFoundException>(() => Suspend().HandleAsync(admin.Id, "65f0c0ffee0000000000c001", Because()));

        Assert.Equal(ErrorCodes.UserNotFound, refused.Reason);
    }

    [Fact]
    public async Task Reactivate_LiftsTheSuspension_JournalsAndTellsTheMember()
    {
        var admin = await AdminAsync();
        var member = await MemberAsync("bot", user => user with { Suspension = new AccountSuspension(Now.AddDays(-1), ModerationRule.SpamOrBot) });

        await Reactivate().HandleAsync(admin.Id, member.Id, new AdminReactivateAccountRequest { Note = "appeal accepted" });

        Assert.Null((await _users.GetByIdAsync(member.Id))!.Suspension);
        var entry = Assert.Single(await _audit.ListOldestFirstAsync());
        Assert.Equal(
            (AdminActionNames.AccountReactivated, member.Id, "note=appeal accepted"),
            (entry.Action, entry.TargetUserId, entry.Reason));
        var told = Assert.Single(_sent);
        Assert.Equal(("bot@example.test", ServerCopy.ModerationEmail.ReactivatedSubject), (told.ToEmail, told.Subject));
    }

    [Fact]
    public async Task Reactivate_AccountNotSuspended_IsAConflict()
    {
        var admin = await AdminAsync();
        var member = await MemberAsync("lea");

        var refused = await Assert.ThrowsAsync<ConflictException>(() => Reactivate().HandleAsync(admin.Id, member.Id, new AdminReactivateAccountRequest()));

        Assert.Equal(ErrorCodes.AccountNotSuspended, refused.Reason);
        Assert.Empty(await _audit.ListOldestFirstAsync());
    }
}
