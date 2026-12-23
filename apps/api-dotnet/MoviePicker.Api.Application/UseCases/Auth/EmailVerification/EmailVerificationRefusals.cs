using MoviePicker.Api.Domain.Exceptions;

namespace MoviePicker.Api.Application.UseCases.Auth.EmailVerification;

public static class EmailVerificationRefusals
{
    public static void ThrowUnlessSent(EmailVerificationSending sending)
    {
        switch (sending)
        {
            case EmailVerificationSending.JustSent:
                throw Errors.EmailConfirmationJustSent();
            case EmailVerificationSending.DailyLimitReached:
                throw Errors.EmailConfirmationDailyLimit(EmailVerificationMailer.MaxEmailsPerAddressPerDay);
            case EmailVerificationSending.NotDelivered:
                throw Errors.EmailNotDelivered();
        }
    }
}
