using System.Diagnostics;
using MongoDB.Driver;

namespace MoviePicker.Api.Infrastructure.Web;

internal sealed class MongoSentrySpans(IHub hub)
    : ActivitySentrySpans(hub, MongoTelemetry.ActivitySourceName, DatabaseOperation)
{
    private const string DatabaseOperation = "db";
    private const string CollectionTag = "db.collection.name";

    protected override void Describe(ISpan span, Activity activity)
    {
        span.Description = activity.DisplayName;
        span.SetData("db.system", "mongodb");
    }

    protected override void Complete(ISpan span, Activity activity)
    {
        if (activity.GetTagItem(CollectionTag) is string collection)
            span.SetData(CollectionTag, collection);
    }
}
