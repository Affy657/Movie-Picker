namespace MoviePicker.Api.Application.UseCases.CspReports;

public interface IReceiveCspReportHandler
{
    void Handle(string body);
}
