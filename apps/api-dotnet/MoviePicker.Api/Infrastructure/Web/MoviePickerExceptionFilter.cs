using System.Net;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Filters;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Exceptions;
using Sentry;

namespace MoviePicker.Api.Infrastructure.Web;

public sealed class MoviePickerExceptionFilter : IExceptionFilter
{
    private readonly IHostEnvironment _env;

    public MoviePickerExceptionFilter(IHostEnvironment env)
    {
        _env = env;
    }

    public void OnException(ExceptionContext context)
    {
        var http = context.HttpContext;

        if (context.Exception is OperationCanceledException && http.RequestAborted.IsCancellationRequested)
            return;

        if (context.Exception is MissingUserIdentityException)
        {
            context.Result = new UnauthorizedResult();
            context.ExceptionHandled = true;
            return;
        }

        if (context.Exception is MoviePickerException ex)
        {
            var statusCode = ToHttpStatus(ex.Kind);
            if (statusCode >= StatusCodes.Status500InternalServerError)
            {
                SentrySdk.CaptureException(context.Exception);
            }

            context.Result = new JsonResult(ApiErrorResponse.FromHttpContext(http, statusCode, ex.Message, ex.Reason, ex.Parameters))
            {
                StatusCode = statusCode
            };
            context.ExceptionHandled = true;
            return;
        }

        if (context.Exception is BadHttpRequestException badRequest)
        {
            context.Result = new JsonResult(
                ApiErrorResponse.FromHttpContext(http, badRequest.StatusCode, badRequest.Message, ReasonOf(badRequest)))
            {
                StatusCode = badRequest.StatusCode
            };
            context.ExceptionHandled = true;
            return;
        }

        SentrySdk.CaptureException(context.Exception);

        var message = _env.IsDevelopment() ? context.Exception.Message : "An internal error occurred";
        context.Result = new JsonResult(
            ApiErrorResponse.FromHttpContext(http, (int)HttpStatusCode.InternalServerError, message, ErrorCodes.InternalError))
        {
            StatusCode = (int)HttpStatusCode.InternalServerError
        };
        context.ExceptionHandled = true;
    }

    private static string ReasonOf(BadHttpRequestException badRequest) =>
        badRequest.StatusCode == StatusCodes.Status413PayloadTooLarge
            ? ErrorCodes.RequestTooLarge
            : ErrorCodes.ValidationFailed;

    internal static int ToHttpStatus(ErrorKind kind) => kind switch
    {
        ErrorKind.InvalidInput => StatusCodes.Status400BadRequest,
        ErrorKind.Unauthorized => StatusCodes.Status401Unauthorized,
        ErrorKind.Forbidden => StatusCodes.Status403Forbidden,
        ErrorKind.NotFound => StatusCodes.Status404NotFound,
        ErrorKind.Conflict => StatusCodes.Status409Conflict,
        ErrorKind.TooManyRequests => StatusCodes.Status429TooManyRequests,
        ErrorKind.ServiceUnavailable => StatusCodes.Status503ServiceUnavailable,
        _ => StatusCodes.Status500InternalServerError
    };
}
