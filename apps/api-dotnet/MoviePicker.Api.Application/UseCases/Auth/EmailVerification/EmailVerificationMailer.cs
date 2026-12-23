using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Application.UseCases.Auth.PasswordReset;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain.Entities;

namespace MoviePicker.Api.Application.UseCases.Auth.EmailVerification;

public sealed class EmailVerificationMailer : IEmailVerificationMailer
{
    public const string SendQuotaScope = "email-verification-email";
    public const int MaxEmailsPerAddressPerDay = 5;
    public const string SiteQuotaScope = "email-verification-site";
    public const int MaxEmailsPerDay = 60;

    private const string WholeSite = "all";

    public static readonly TimeSpan TokenLifetime = TimeSpan.FromHours(48);
    public static readonly TimeSpan EarlyMemberTokenLifetime = TimeSpan.FromDays(30);

    private static readonly TimeSpan ResendThrottle = TimeSpan.FromSeconds(60);
    private static readonly TimeSpan EmailQuotaWindow = TimeSpan.FromHours(24);

    private readonly IEmailVerificationTokenRepository _tokens;
    private readonly IEmailSender _emailSender;
    private readonly MoviePickerOptions _options;
    private readonly ISharedQuota _quota;
    private readonly TimeProvider _clock;
    private readonly ILogger<EmailVerificationMailer> _logger;

    public EmailVerificationMailer(
        IEmailVerificationTokenRepository tokens,
        IEmailSender emailSender,
        IOptions<MoviePickerOptions> options,
        ISharedQuota quota,
        TimeProvider clock,
        ILogger<EmailVerificationMailer> logger)
    {
        _tokens = tokens;
        _emailSender = emailSender;
        _options = options.Value;
        _quota = quota;
        _clock = clock;
        _logger = logger;
    }

    public async Task<EmailVerificationSending> SendAsync(User user, string? locale, CancellationToken ct = default)
    {
        if (user.EmailVerifiedAt is not null)
            return EmailVerificationSending.AlreadyConfirmed;

        return await DeliverAsync(
            user,
            user.Email,
            again: true,
            TokenLifetime,
            _ => null,
            url => EmailVerificationEmailFactory.Build(user.Email, url, locale),
            ct);
    }

    public async Task<EmailVerificationSending> SendToEarlyMemberAsync(User user, CancellationToken ct = default)
    {
        if (user.EmailVerifiedAt is not null)
            return EmailVerificationSending.AlreadyConfirmed;

        return await DeliverAsync(
            user,
            user.Email,
            again: true,
            EarlyMemberTokenLifetime,
            _ => null,
            url => EmailVerificationEmailFactory.BuildForEarlyMember(user.Email, user.Handle, url),
            ct);
    }

    public async Task<EmailVerificationSending> SendToPendingAddressAsync(
        User user, bool again, string? locale, CancellationToken ct = default)
    {
        if (user.PendingEmail is not { } newAddress)
            return EmailVerificationSending.AlreadyConfirmed;

        return await DeliverAsync(
            user,
            newAddress,
            again,
            TokenLifetime,
            token => NewAddressProof.Of(token, newAddress),
            url => EmailVerificationEmailFactory.BuildForNewAddress(newAddress, user.Handle, url, locale),
            ct);
    }

    private async Task<EmailVerificationSending> DeliverAsync(
        User user,
        string address,
        bool again,
        TimeSpan lifetime,
        Func<string, string?> newAddressHash,
        Func<Uri, EmailMessage> compose,
        CancellationToken ct)
    {
        var now = _clock.GetUtcNow();
        if (again && await WasJustSentAsync(user.Id, now, ct))
        {
            _logger.LogInformation("EmailVerification: throttled for {UserId}", user.Id);
            return EmailVerificationSending.JustSent;
        }

        if (!await _quota.TryConsumeAsync(
            SendQuotaScope, address.ToLowerInvariant(), MaxEmailsPerAddressPerDay, EmailQuotaWindow, ct))
        {
            _logger.LogWarning("EmailVerification: daily cap reached for {UserId}", user.Id);
            return EmailVerificationSending.DailyLimitReached;
        }

        if (!await _quota.TryConsumeAsync(SiteQuotaScope, WholeSite, MaxEmailsPerDay, EmailQuotaWindow, ct))
        {
            await _quota.ReleaseAsync(SendQuotaScope, address.ToLowerInvariant(), EmailQuotaWindow, ct);
            _logger.LogError(
                "EmailVerification: the site spent its {Max} confirmation emails of the day, none sent to {UserId}",
                MaxEmailsPerDay,
                user.Id);
            return EmailVerificationSending.NotDelivered;
        }

        var (plain, hash) = PasswordResetTokenFactory.Generate();
        var issued = await _tokens.AddAsync(
            new EmailVerificationToken
            {
                UserId = user.Id,
                TokenHash = hash,
                NewAddressHash = newAddressHash(plain),
                CreatedAt = now,
                ExpiresAtUtc = now.Add(lifetime)
            },
            ct);

        var confirmationUrl = new Uri((_options.PublicWebBaseUrl?.TrimEnd('/') ?? "") + FrontRoutes.VerifyEmailWithToken(plain));
        try
        {
            await _emailSender.SendAsync(compose(confirmationUrl), ct);
            _logger.LogInformation(
                "EmailVerification: email sent to {UserId} (tokenId={TokenId})", user.Id, issued.Id);
            return EmailVerificationSending.Sent;
        }
        catch (EmailDeliveryException ex)
        {
            _logger.LogWarning(
                ex,
                "EmailVerification: email send failed for {UserId} (tokenId={TokenId}, status={Status})",
                user.Id, issued.Id, ex.StatusCode);
            await _tokens.ConsumeAllForUserAsync(user.Id, now, ct);
            return EmailVerificationSending.NotDelivered;
        }
    }

    private async Task<bool> WasJustSentAsync(string userId, DateTimeOffset now, CancellationToken ct) =>
        await _tokens.GetLatestForUserAsync(userId, ct) is { ConsumedAt: null } latest
        && now - latest.CreatedAt < ResendThrottle;
}
