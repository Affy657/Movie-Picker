namespace MoviePicker.Api.Application.UseCases.Auth.EmailVerification;

public enum EmailVerificationSending
{
    Sent,
    AlreadyConfirmed,
    JustSent,
    DailyLimitReached,
    NotDelivered
}
