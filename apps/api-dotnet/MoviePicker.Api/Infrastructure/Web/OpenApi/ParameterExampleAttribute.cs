namespace MoviePicker.Api.Infrastructure.Web.OpenApi;

[AttributeUsage(AttributeTargets.Method, AllowMultiple = true)]
public sealed class ParameterExampleAttribute : Attribute
{
    public ParameterExampleAttribute(string name, string value)
    {
        Name = name;
        Value = value;
    }

    public string Name { get; }

    public string Value { get; }
}
