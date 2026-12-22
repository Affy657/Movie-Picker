using MoviePicker.Api.Application.UseCases.CspReports;

namespace MoviePicker.Api.Application.Ports;

public interface ICspViolationSink
{
    void Report(CspViolation violation);
}
