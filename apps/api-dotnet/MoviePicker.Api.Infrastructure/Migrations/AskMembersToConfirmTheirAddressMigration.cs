using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.EmailVerification;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Infrastructure.Migrations;

public sealed class AskMembersToConfirmTheirAddressMigration : IDataMigration
{
    public static readonly DateTimeOffset AddressesConfirmedAtSignUpSince = new(2026, 11, 26, 0, 0, 0, TimeSpan.Zero);
    public static readonly DateTimeOffset AskedSince = new(2026, 12, 23, 0, 0, 0, TimeSpan.Zero);

    private const string ProductionHost = "www.movie-picker.fr";
    private static readonly TimeSpan DefaultPause = TimeSpan.FromSeconds(1);

    private readonly IUserRepository _users;
    private readonly IEmailVerificationTokenRepository _tokens;
    private readonly IEmailVerificationMailer _mailer;
    private readonly MoviePickerOptions _options;
    private readonly ILogger<AskMembersToConfirmTheirAddressMigration> _logger;
    private readonly TimeSpan _pause;

    public AskMembersToConfirmTheirAddressMigration(
        IUserRepository users,
        IEmailVerificationTokenRepository tokens,
        IEmailVerificationMailer mailer,
        IOptions<MoviePickerOptions> options,
        ILogger<AskMembersToConfirmTheirAddressMigration> logger,
        TimeSpan? pause = null)
    {
        _users = users;
        _tokens = tokens;
        _mailer = mailer;
        _options = options.Value;
        _logger = logger;
        _pause = pause ?? DefaultPause;
    }

    public string Id => "2026-12-23-001-ask-members-to-confirm-their-address";

    public async Task<long> ExecuteAsync(CancellationToken ct = default)
    {
        if (!Uri.TryCreate(_options.PublicWebBaseUrl, UriKind.Absolute, out var site) || site.Host != ProductionHost)
            return 0;

        var asked = 0L;
        foreach (var user in await _users.ListUnconfirmedAsync(ct))
        {
            ct.ThrowIfCancellationRequested();
            if (user.Suspension is not null || await WasAlreadyAskedAsync(user, ct))
                continue;
            if (await AskAsync(user, ct))
                asked++;
            await Task.Delay(_pause, ct);
        }

        return asked;
    }

    private async Task<bool> WasAlreadyAskedAsync(User user, CancellationToken ct) =>
        await _tokens.GetLatestForUserAsync(user.Id, ct) is { } latest && latest.CreatedAt >= AskedSince;

    private async Task<bool> AskAsync(User user, CancellationToken ct)
    {
        try
        {
            var sending = user.CreatedAt < AddressesConfirmedAtSignUpSince
                ? await _mailer.SendToEarlyMemberAsync(user, ct)
                : await _mailer.SendAsync(user, locale: null, ct);
            if (sending == EmailVerificationSending.Sent)
                return true;
            _logger.LogWarning("Address confirmation not asked to {UserId}: {Sending}", user.Id, sending);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            _logger.LogWarning(ex, "Address confirmation not asked to {UserId}", user.Id);
        }

        return false;
    }
}
