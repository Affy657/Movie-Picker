using MoviePicker.Api.Application.Ports;
using MoviePicker.Api.Infrastructure.Persistence.InMemory;

namespace MoviePicker.Api.Tests.Infrastructure.Persistence.InMemory;

public sealed class InMemoryPhotoReportRepositoryTests : PhotoReportRepositoryContract
{
    protected override IPhotoReportRepository Reports { get; } = new InMemoryPhotoReportRepository();
}
