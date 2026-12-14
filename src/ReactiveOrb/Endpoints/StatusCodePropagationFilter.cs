// (c) 2024-2026 Francesco Del Re <francesco.delre.87@gmail.com>
// This code is licensed under MIT license (see LICENSE.txt for details)
using Microsoft.AspNetCore.Http.Metadata;

namespace ReactiveOrb.API.Endpoints;

/// <summary>
/// Copies the status code of a typed result (201, 404, 400...) onto the response
/// as soon as the handler returns, before the result is executed.
/// </summary>
/// <remarks>
/// WART reads <c>HttpResponse.StatusCode</c> right after the handler runs, when an
/// <see cref="IResult"/> has not written it yet, so every Minimal API event would carry 200.
/// Registered after <c>UseWart()</c>, this filter runs inside WART's one and fixes that.
/// </remarks>
internal sealed class StatusCodePropagationFilter : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var result = await next(context);

        var inner = result;
        while (inner is INestedHttpResult nested)
        {
            inner = nested.Result;
        }

        if (inner is IStatusCodeHttpResult { StatusCode: { } statusCode } && !context.HttpContext.Response.HasStarted)
        {
            context.HttpContext.Response.StatusCode = statusCode;
        }

        return result;
    }
}
