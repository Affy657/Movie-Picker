using System.Reflection;
using System.Reflection.Emit;
using System.Runtime.CompilerServices;
using MoviePicker.Api.Configuration;
using MoviePicker.Api.Domain;
using MoviePicker.Api.Domain.Exceptions;
using MoviePicker.Api.Infrastructure.Persistence.Mongo;

namespace MoviePicker.Api.Infrastructure.Web.OpenApi;

public sealed record ErrorReason(int Status, string Reason);

public sealed class ReachableErrors
{
    private static readonly Lazy<ReachableErrors> ApiInstance = new(() => new ReachableErrors(typeof(ReachableErrors).Assembly, typeof(MoviePickerOptions).Assembly, typeof(MongoRepositoryRegistration).Assembly, typeof(Errors).Assembly));

    private readonly HashSet<Assembly> _assemblies;
    private readonly Type[] _types;
    private readonly HashSet<string> _codes;
    private readonly Dictionary<MethodBase, ErrorReason?> _factories = [];
    private readonly Dictionary<MethodBase, List<MethodBase>> _callees = [];
    private readonly Dictionary<MethodBase, IReadOnlySet<ErrorReason>> _closures = [];
    private readonly Lock _gate = new();

    public ReachableErrors(params Assembly[] assemblies)
    {
        _assemblies = [.. assemblies];
        _types = [.. assemblies.SelectMany(assembly => assembly.GetTypes())];
        _codes = [.. ServedValues.StringConstantsOf(typeof(ErrorCodes))];
    }

    public static ReachableErrors Api => ApiInstance.Value;

    public IReadOnlySet<ErrorReason> From(MethodInfo action)
    {
        lock (_gate)
        {
            if (_closures.TryGetValue(action, out var known))
                return known;
            var reasons = Collect(action);
            _closures[action] = reasons;
            return reasons;
        }
    }

    public ErrorReason? ReasonOfFactory(MethodInfo factory)
    {
        lock (_gate)
            return FactoryReason(factory);
    }

    private HashSet<ErrorReason> Collect(MethodBase root)
    {
        var reasons = new HashSet<ErrorReason>();
        var visited = new HashSet<MethodBase> { root };
        var pending = new Stack<MethodBase>();
        pending.Push(root);
        while (pending.TryPop(out var method))
        {
            foreach (var callee in CalleesOf(method))
            {
                if (FactoryReason(callee) is { } reason)
                    reasons.Add(reason);
                else if (visited.Add(callee))
                    pending.Push(callee);
            }
        }

        return reasons;
    }

    private List<MethodBase> CalleesOf(MethodBase method)
    {
        if (_callees.TryGetValue(method, out var known))
            return known;
        var callees = new List<MethodBase>();
        foreach (var called in CalledMethods(method))
            callees.AddRange(Expand(called));
        callees.AddRange(StateMachineBodyOf(method));
        _callees[method] = callees;
        return callees;
    }

    private IEnumerable<MethodBase> CalledMethods(MethodBase method)
    {
        foreach (var (kind, token) in IlMethodReader.TokensOf(method))
        {
            if (kind == OperandType.InlineMethod && Resolve(method, token) is { } called && (Owns(called) || called.DeclaringType == typeof(Errors)))
                yield return Definition(called);
        }
    }

    private static MethodBase? Resolve(MethodBase method, int token)
    {
        try
        {
            return method.Module.ResolveMethod(
                token,
                method.DeclaringType is { IsGenericType: true } type ? type.GetGenericArguments() : null,
                method is MethodInfo { IsGenericMethod: true } generic ? generic.GetGenericArguments() : null);
        }
        catch (ArgumentException)
        {
            return null;
        }
    }

    private bool Owns(MethodBase method) => _assemblies.Contains(method.Module.Assembly);

    private static MethodBase Definition(MethodBase method) =>
        method.Module.ResolveMethod(method.MetadataToken) ?? method;

    private IEnumerable<MethodBase> Expand(MethodBase called)
    {
        yield return called;
        if (called is not MethodInfo { IsAbstract: true } abstractMethod)
            yield break;
        foreach (var implementation in ImplementationsOf(abstractMethod))
            yield return implementation;
    }

    private IEnumerable<MethodBase> ImplementationsOf(MethodInfo abstractMethod)
    {
        var owner = abstractMethod.DeclaringType!;
        foreach (var type in _types.Where(candidate => candidate is { IsClass: true, IsAbstract: false }))
        {
            var target = owner.IsInterface
                ? InterfaceTarget(type, owner, abstractMethod)
                : OverrideOf(type, abstractMethod);
            if (target is not null)
                yield return Definition(target);
        }
    }

    private static MethodInfo? InterfaceTarget(Type type, Type owner, MethodInfo abstractMethod)
    {
        var implemented = type.GetInterfaces().FirstOrDefault(candidate =>
            candidate == owner || (candidate.IsGenericType && candidate.GetGenericTypeDefinition() == owner));
        if (implemented is null)
            return null;
        var map = type.GetInterfaceMap(implemented);
        var index = Array.FindIndex(map.InterfaceMethods, method => method.MetadataToken == abstractMethod.MetadataToken);
        return index < 0 ? null : map.TargetMethods[index];
    }

    private static MethodInfo? OverrideOf(Type type, MethodInfo abstractMethod) =>
        type.IsSubclassOf(abstractMethod.DeclaringType!)
            ? type.GetRuntimeMethods().FirstOrDefault(method =>
                method.DeclaringType == type
                && method.GetBaseDefinition().MetadataToken == abstractMethod.MetadataToken
                && method.GetBaseDefinition().Module == abstractMethod.Module)
            : null;

    private static IEnumerable<MethodBase> StateMachineBodyOf(MethodBase method)
    {
        var stateMachine = method.GetCustomAttribute<StateMachineAttribute>()?.StateMachineType;
        if (stateMachine is null)
            return [];
        return stateMachine.GetInterfaces()
            .SelectMany(contract => stateMachine.GetInterfaceMap(contract).TargetMethods)
            .Where(target => target.Name.EndsWith(nameof(System.Collections.IEnumerator.MoveNext), StringComparison.Ordinal)
                             || target.Name.EndsWith(nameof(IAsyncStateMachine.MoveNext), StringComparison.Ordinal))
            .Distinct();
    }

    private ErrorReason? FactoryReason(MethodBase method)
    {
        if (method.DeclaringType != typeof(Errors) || method is not MethodInfo factory)
            return null;
        if (_factories.TryGetValue(factory, out var known))
            return known;
        var invoked = ReasonFromInvocation(factory);
        var reason = invoked is not null && _codes.Contains(invoked.Reason) ? invoked : ReasonFromLiterals(factory);
        _factories[factory] = reason;
        return reason;
    }

    private static ErrorReason? ReasonFromInvocation(MethodInfo factory)
    {
        try
        {
            var error = factory.Invoke(null, factory.GetParameters().Select(DefaultArgument).ToArray()) as MoviePickerException;
            return error?.Reason is { } reason ? new ErrorReason(MoviePickerExceptionFilter.ToHttpStatus(error.Kind), reason) : null;
        }
        catch (TargetInvocationException)
        {
            return null;
        }
    }

    private ErrorReason? ReasonFromLiterals(MethodInfo factory)
    {
        var reason = IlMethodReader.TokensOf(factory)
            .Where(operand => operand.Kind == OperandType.InlineString)
            .Select(operand => factory.Module.ResolveString(operand.Token))
            .FirstOrDefault(_codes.Contains);
        var kind = ErrorKindOf(factory.ReturnType);
        return reason is null || kind is null ? null : new ErrorReason(MoviePickerExceptionFilter.ToHttpStatus(kind.Value), reason);
    }

    private static ErrorKind? ErrorKindOf(Type exceptionType)
    {
        var constructor = exceptionType.GetConstructors().FirstOrDefault();
        if (constructor is null)
            return null;
        try
        {
            return (constructor.Invoke(constructor.GetParameters().Select(DefaultArgument).ToArray()) as MoviePickerException)?.Kind;
        }
        catch (TargetInvocationException)
        {
            return null;
        }
    }

    private static object? DefaultArgument(ParameterInfo parameter)
    {
        if (parameter.HasDefaultValue)
            return parameter.DefaultValue;
        if (parameter.ParameterType == typeof(string))
            return new NullabilityInfoContext().Create(parameter).WriteState == NullabilityState.Nullable ? null : string.Empty;
        return parameter.ParameterType.IsValueType ? Activator.CreateInstance(parameter.ParameterType) : null;
    }
}
