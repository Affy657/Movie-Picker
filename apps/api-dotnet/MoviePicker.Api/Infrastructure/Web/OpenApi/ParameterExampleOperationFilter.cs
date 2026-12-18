using System.Reflection;
using System.Text.Json.Nodes;
using Microsoft.OpenApi;
using Swashbuckle.AspNetCore.SwaggerGen;

namespace MoviePicker.Api.Infrastructure.Web.OpenApi;

public sealed class ParameterExampleOperationFilter : IOperationFilter
{
    public void Apply(OpenApiOperation operation, OperationFilterContext context)
    {
        foreach (var example in context.MethodInfo.GetCustomAttributes<ParameterExampleAttribute>())
        {
            var parameter = operation.Parameters?.OfType<OpenApiParameter>().FirstOrDefault(candidate => candidate.Name == example.Name)
                ?? throw new InvalidOperationException(
                    $"{context.MethodInfo.DeclaringType?.Name}.{context.MethodInfo.Name} gives an example for '{example.Name}', which is not one of its parameters.");
            parameter.Example = JsonValue.Create(example.Value);
        }
    }
}
