using Swashbuckle.AspNetCore.SwaggerGen;

namespace MoviePicker.Api.Infrastructure.Web.OpenApi;

public static class ServedJsonContract
{
    public static void DescribeServedJson(this SwaggerGenOptions options)
    {
        options.SupportNonNullableReferenceTypes();
        options.UseAllOfToExtendReferenceSchemas();
        options.SchemaFilter<AlwaysWrittenResponsePropertiesSchemaFilter>();
        options.SchemaFilter<ServedStringValuesSchemaFilter>();
        options.ParameterFilter<ServedParameterValuesFilter>();
        options.OperationFilter<ParameterExampleOperationFilter>();
        options.OperationFilter<ErrorReasonsOperationFilter>();
        options.OperationFilter<ApiErrorResponseOperationFilter>();
        options.AddSecurityDefinition(SessionCookieSecurityOperationFilter.SchemeName, SessionCookieSecurityOperationFilter.Scheme);
        options.OperationFilter<SessionCookieSecurityOperationFilter>();
    }
}
