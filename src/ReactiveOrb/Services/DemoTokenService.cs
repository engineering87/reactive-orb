// (c) 2024-2026 Francesco Del Re <francesco.delre.87@gmail.com>
// This code is licensed under MIT license (see LICENSE.txt for details)
using System.Security.Claims;
using System.Text;
using Microsoft.IdentityModel.JsonWebTokens;
using Microsoft.IdentityModel.Tokens;

namespace ReactiveOrb.API.Services;

/// <summary>
/// Issues short-lived JWTs for the orb viewer, signed with the same key WART uses
/// to protect its hub. It stands in for a real identity provider in this demo.
/// </summary>
public sealed class DemoTokenService(string signingKey, TimeProvider time)
{
    public static readonly TimeSpan Lifetime = TimeSpan.FromHours(1);

    private readonly SigningCredentials _credentials = new(
        new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
        SecurityAlgorithms.HmacSha256);

    public DemoToken Issue(string viewer)
    {
        var now = time.GetUtcNow();
        var expires = now.Add(Lifetime);

        var token = new JsonWebTokenHandler().CreateToken(new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(
            [
                new Claim(JwtRegisteredClaimNames.Sub, viewer),
                new Claim(JwtRegisteredClaimNames.Jti, Guid.NewGuid().ToString("N")),
                new Claim(ClaimTypes.Name, viewer),
            ]),
            IssuedAt = now.UtcDateTime,
            NotBefore = now.UtcDateTime,
            Expires = expires.UtcDateTime,
            SigningCredentials = _credentials,
        });

        return new DemoToken(token, expires);
    }
}

/// <summary>An access token for the hub and its expiry.</summary>
public sealed record DemoToken(string AccessToken, DateTimeOffset ExpiresAt);
