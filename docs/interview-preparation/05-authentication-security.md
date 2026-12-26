# Authentication and security

[Study plan](00-study-roadmap.md) · [Next chapter](06-mongodb-database.md) · 10 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## 05.01 · Can a fan register as admin?

**Difficulty** — Beginner

**Interview Answer**

The public registration schema accepts name, email and password only. Strict validation rejects extra role fields. The stored fan role is user. Administration requires a separately provisioned account and a backend role check. For example, sending an extra role property to public signup should fail validation. The correct place to prove this is the HTTP test, regardless of the form.

**Hinglish Explanation**

Body mein admin bhejne se permission nahi milti.

**Actual Project Implementation**

In `registrationSchema` — Add a role field to a local signup test.

**Source Code Reference** — [`backend/src/validators/auth.validator.ts:12–17`](../../backend/src/validators/auth.validator.ts#L12-L17) · `registrationSchema`

**Code Snippet**

```ts
const registrationSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
```

**Why This Approach**

Removing privilege choices from public input closes a mass-assignment path.

**Follow-up Questions**

- **Where do passwords become hashes?** The User model hashes changed passwords in its save path with bcrypt cost 12. Login compares a candidate with the stored hash. The password is normally excluded from reads, and the service returns a safe projection.
- **How does login avoid exposing account details?** The service explicitly loads the password for comparison and handles either a missing user or a mismatch as failed credentials. Successful login returns a signed access credential and serialized user. A safe projection excludes the hash even after selecting it.

**Common Mistake** — Hiding a role dropdown as the sole control.

## 05.02 · Where do passwords become hashes?

**Difficulty** — Beginner

**Interview Answer**

The User model hashes changed passwords in its save path with bcrypt cost 12. Login compares a candidate with the stored hash. The password is normally excluded from reads, and the service returns a safe projection. I would also verify that updating an unrelated field does not hash the already stored hash a second time, which would break future logins.

**Hinglish Explanation**

Password compare hota hai, decrypt nahi.

**Actual Project Implementation**

In `userSchema` — Confirm an unchanged password is not rehashed on save.

**Source Code Reference** — [`backend/src/models/user.model.ts:74–75`](../../backend/src/models/user.model.ts#L74-L75) · `userSchema`

**Code Snippet**

```ts
  this.password = await bcrypt.hash(this.password, 12)
  this.$locals[passwordHashLocalKey] = this.password
```

**Why This Approach**

Save middleware centralizes hashing but a new direct update path would need separate review.

**Follow-up Questions**

- **How does login avoid exposing account details?** The service explicitly loads the password for comparison and handles either a missing user or a mismatch as failed credentials. Successful login returns a signed access credential and serialized user. A safe projection excludes the hash even after selecting it.
- **Can a fan register as admin?** The public registration schema accepts name, email and password only. Strict validation rejects extra role fields. The stored fan role is user. Administration requires a separately provisioned account and a backend role check.

**Common Mistake** — Assuming every update runs save hooks.

## 05.03 · How does login avoid exposing account details?

**Difficulty** — Beginner

**Interview Answer**

The service explicitly loads the password for comparison and handles either a missing user or a mismatch as failed credentials. Successful login returns a signed access credential and serialized user. A safe projection excludes the hash even after selecting it. I would assert the exact fields exposed on signup, login and current-user reads. Using the same serializer limits accidental differences between them.

**Hinglish Explanation**

Login query ko hash chahiye, client ko nahi.

**Actual Project Implementation**

In `loginUser` — Inspect the safe user keys returned on successful login.

**Source Code Reference** — [`backend/src/services/auth.service.ts:76–77`](../../backend/src/services/auth.service.ts#L76-L77) · `loginUser`

**Code Snippet**

```ts
  if (!user || !(await user.comparePassword(input.password))) {
    throw new AppError('Invalid email or password', 401)
```

**Why This Approach**

A shared failure response limits obvious account disclosure but does not guarantee equal timing.

**Follow-up Questions**

- **What does the JWT contain?** The signed access token includes subject, email, role, token type, issuer and expiry. The service signs with HS256 using the backend secret and configured lifetime. Clients present the token as proof of authentication.
- **Where do passwords become hashes?** The User model hashes changed passwords in its save path with bcrypt cost 12. Login compares a candidate with the stored hash. The password is normally excluded from reads, and the service returns a safe projection.

**Common Mistake** — Returning the entire user document.

## 05.04 · What does the JWT contain?

**Difficulty** — Beginner

**Interview Answer**

The signed access token includes subject, email, role, token type, issuer and expiry. The service signs with HS256 using the backend secret and configured lifetime. Clients present the token as proof of authentication. A fan can inspect their own token, so I would never put a password or Gemini credential into its claims. Transport still requires HTTPS.

**Hinglish Explanation**

JWT ka payload readable hai, signature tampering pakadta hai.

**Actual Project Implementation**

In `generateAccessToken` — Check the issuer and access type in an isolated token test.

**Source Code Reference** — [`backend/src/utils/jwt.ts:31–32`](../../backend/src/utils/jwt.ts#L31-L32) · `generateAccessToken`

**Code Snippet**

```ts
      expiresIn: env.JWT_EXPIRES_IN as SignOptions['expiresIn'],
      issuer: 'krikbuzz-live',
```

**Why This Approach**

Signing protects integrity and does not conceal payload fields. Keep private information out of claims.

**Follow-up Questions**

- **Why go beyond decoding a JWT?** Decoding just reads fields. Authorization requires a verified issuer, signature and valid claims. Verification restricts the algorithm and checks subject, email, role and access type. Expired tokens produce a distinct failure classification.
- **How does login avoid exposing account details?** The service explicitly loads the password for comparison and handles either a missing user or a mismatch as failed credentials. Successful login returns a signed access credential and serialized user. A safe projection excludes the hash even after selecting it.

**Common Mistake** — Calling a JWT encrypted by default.

## 05.05 · Why go beyond decoding a JWT?

**Difficulty** — Intermediate

**Interview Answer**

Decoding just reads fields. Authorization requires a verified issuer, signature and valid claims. Verification restricts the algorithm and checks subject, email, role and access type. Expired tokens produce a distinct failure classification. A token could be cryptographically valid for another issuer or have the wrong intended type. Those checks are distinct from verifying the signature.

**Hinglish Explanation**

Token padhna aur token verify karna alag hai.

**Actual Project Implementation**

In `verifyAccessToken` — Exercise expired and malformed credentials separately.

**Source Code Reference** — [`backend/src/utils/jwt.ts:40–42`](../../backend/src/utils/jwt.ts#L40-L42) · `verifyAccessToken`

**Code Snippet**

```ts
      algorithms: ['HS256'],
      issuer: 'krikbuzz-live',
    }) as JwtPayload
```

**Why This Approach**

A clear failure contract lets HTTP and sockets share the same identity rules.

**Follow-up Questions**

- **Why read the user again after JWT verification?** A signed token can remain valid after an account is removed or its role changes. HTTP authentication loads the subject from MongoDB. Role authorization uses the authenticated request identity. Missing authentication and denied permissions have different responses.
- **What does the JWT contain?** The signed access token includes subject, email, role, token type, issuer and expiry. The service signs with HS256 using the backend secret and configured lifetime. Clients present the token as proof of authentication.

**Common Mistake** — Trusting the role before verification.

## 05.06 · Why read the user again after JWT verification?

**Difficulty** — Intermediate

**Interview Answer**

A signed token can remain valid after an account is removed or its role changes. HTTP authentication loads the subject from MongoDB. Role authorization uses the authenticated request identity. Missing authentication and denied permissions have different responses. For example, a verified ordinary account trying to simulate a match should get a forbidden response even if the frontend never exposes that control.

**Hinglish Explanation**

Purane token ka role ab galat ho sakta hai.

**Actual Project Implementation**

In `authenticate` — Compare an unauthenticated caller and an authenticated fan.

**Source Code Reference** — [`backend/src/middleware/auth.middleware.ts:39`](../../backend/src/middleware/auth.middleware.ts#L39-L39) · `authenticate`

**Code Snippet**

```ts
  const user = await User.findById(result.payload.sub).exec()
```

**Why This Approach**

A database lookup costs latency but makes current account state relevant.

**Follow-up Questions**

- **How do guest and invalid socket connections differ?** A public viewer can omit credentials. An explicitly supplied invalid token must fail the handshake. The middleware verifies access credentials and loads the account ID and role. That server identity determines membership in personal rooms.
- **Why go beyond decoding a JWT?** Decoding just reads fields. Authorization requires a verified issuer, signature and valid claims. Verification restricts the algorithm and checks subject, email, role and access type. Expired tokens produce a distinct failure classification.

**Common Mistake** — Assuming a valid token authorizes every operation.

## 05.07 · How do guest and invalid socket connections differ?

**Difficulty** — Intermediate

**Interview Answer**

A public viewer can omit credentials. An explicitly supplied invalid token must fail the handshake. The middleware verifies access credentials and loads the account ID and role. That server identity determines membership in personal rooms. A handshake containing a forged admin role cannot choose the stored role. The public score room and private reward channel have different trust requirements.

**Hinglish Explanation**

Token missing aur token galat do alag cases hain.

**Actual Project Implementation**

In `authenticateSocket` — Compare absent credentials with an empty token field.

**Source Code Reference** — [`backend/src/sockets/socket-auth.ts:33–34`](../../backend/src/sockets/socket-auth.ts#L33-L34) · `authenticateSocket`

**Code Snippet**

```ts
    const user = await User.findById(sub).select('_id role').lean().exec()
    if (!user || exp * 1000 <= Date.now()) return reject()
```

**Why This Approach**

Guests retain access to public scores without receiving other fans’ private results.

**Follow-up Questions**

- **What if the JWT expires mid-match?** The server tracks expiry for authenticated sockets and emits an expiry signal before disconnecting. The protected event guard can also check expiry. The frontend handles session loss and reconnects under appropriate credentials. There is no refresh-token endpoint here.
- **Why read the user again after JWT verification?** A signed token can remain valid after an account is removed or its role changes. HTTP authentication loads the subject from MongoDB. Role authorization uses the authenticated request identity. Missing authentication and denied permissions have different responses.

**Common Mistake** — Silently downgrading an invalid token.

## 05.08 · What if the JWT expires mid-match?

**Difficulty** — Intermediate

**Interview Answer**

The server tracks expiry for authenticated sockets and emits an expiry signal before disconnecting. The protected event guard can also check expiry. The frontend handles session loss and reconnects under appropriate credentials. There is no refresh-token endpoint here. I would test expiry while the match is live and ensure a subsequent guest connection cannot keep receiving private evaluation messages.

**Hinglish Explanation**

Socket connected hai toh token forever valid nahi.

**Actual Project Implementation**

In `bindSocketSession` — Check private membership when the token expires.

**Source Code Reference** — [`backend/src/sockets/socket-auth.ts:51–52`](../../backend/src/sockets/socket-auth.ts#L51-L52) · `bindSocketSession`

**Code Snippet**

```ts
      socket.emit('auth:expired')
      socket.disconnect(true)
```

**Why This Approach**

Expiry limits stale access even on a persistent transport.

**Follow-up Questions**

- **Does CORS secure the prediction API?** CORS governs browser access to responses from another origin. Express uses CLIENT_URL and the socket servers check an origin list. Submission separately requires authentication, an allowed role and a valid window.
- **How do guest and invalid socket connections differ?** A public viewer can omit credentials. An explicitly supplied invalid token must fail the handshake. The middleware verifies access credentials and loads the account ID and role. That server identity determines membership in personal rooms.

**Common Mistake** — Promising automatic refresh tokens.

## 05.09 · Does CORS secure the prediction API?

**Difficulty** — Intermediate

**Interview Answer**

CORS governs browser access to responses from another origin. Express uses CLIENT_URL and the socket servers check an origin list. Submission separately requires authentication, an allowed role and a valid window. A direct API client can reach the same URL without enforcing browser CORS. That is why I would test authorization at the route itself.

**Hinglish Explanation**

Allowed website hona valid fan hone ke barabar nahi.

**Actual Project Implementation**

In `app` — Compare a browser preflight with a direct API client.

**Source Code Reference** — [`backend/src/app.ts:33–34`](../../backend/src/app.ts#L33-L34) · `app`

**Code Snippet**

```ts
  cors({
    origin: env.CLIENT_URL,
```

**Why This Approach**

Non-browser clients can omit Origin so the service must enforce permissions independently.

**Follow-up Questions**

- **What is the risk of sessionStorage?** A tab can restore its session after a reload, but JavaScript on that origin can read the access token. The app stores the bearer credential there and clears it on logout. I would keep untrusted content as text and assess a cookie design with CSRF protection separately.
- **What if the JWT expires mid-match?** The server tracks expiry for authenticated sockets and emits an expiry signal before disconnecting. The protected event guard can also check expiry. The frontend handles session loss and reconnects under appropriate credentials. There is no refresh-token endpoint here.

**Common Mistake** — Using CORS as authentication.

## 05.10 · What is the risk of sessionStorage?

**Difficulty** — Intermediate

**Interview Answer**

A tab can restore its session after a reload, but JavaScript on that origin can read the access token. The app stores the bearer credential there and clears it on logout. I would keep untrusted content as text and assess a cookie design with CSRF protection separately. On logout I would verify that the stored credential disappears, the greeting clears and the next connection uses the current guest identity.

**Hinglish Explanation**

Session chhota ho tab bhi malicious script token padh sakti hai.

**Actual Project Implementation**

In `tokenStorage.get` — Reload a tab and then log out.

**Source Code Reference** — [`frontend/src/utils/tokenStorage.ts:6–7`](../../frontend/src/utils/tokenStorage.ts#L6-L7) · `tokenStorage.get`

**Code Snippet**

```ts
    return window.sessionStorage.getItem(ACCESS_TOKEN_KEY)
  },
```

**Why This Approach**

Tab-scoped lifetime is convenient yet an XSS bug remains serious.

**Follow-up Questions**

- **Can a fan register as admin?** The public registration schema accepts name, email and password only. Strict validation rejects extra role fields. The stored fan role is user. Administration requires a separately provisioned account and a backend role check.
- **Does CORS secure the prediction API?** CORS governs browser access to responses from another origin. Express uses CLIENT_URL and the socket servers check an origin list. Submission separately requires authentication, an allowed role and a valid window.

**Common Mistake** — Claiming HttpOnly cookies are already used.
