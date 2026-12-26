# WebSocket and real-time recovery

[Study plan](00-study-roadmap.md) · [Next chapter](09-predictions-leaderboard.md) · 15 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## Replay drill

```mermaid
sequenceDiagram
 participant C as Native viewer
 participant W as NativeStream
 participant D as MongoDB
 C->>W: /ws?matchId=demo&since=40
 W->>W: Install pending map
 W->>D: Capture head 43
 D-->>W: Ordered rows 41 through 43
 W->>W: Live 43 and 44 enter pending
 W-->>C: 41, 42, 43
 W->>W: Drop overlap 43 and drain 44
 W-->>C: 44
 W->>W: Clear pending without awaiting
 W-->>C: Live 45
```

If the viewer applied only 42 before disconnection, reconnect with 42 even if the server attempted 43. Explain separately how React joins a Socket.IO room and reconciles a summary. The two recovery protocols are distinct.

## 08.01 · How does HTTP become a native WebSocket?

**Difficulty** — Intermediate

**Interview Answer**

A client requests an HTTP upgrade on the existing server. The native handler checks the path, origin and parameters before handing the connection to ws. A successful connection can receive successive frames without new REST requests. An ordinary HTTP read is still useful for snapshots and diagnostics. The long-lived channel provides updates as commits occur, without polling on every render.

**Hinglish Explanation**

Handshake ek baar, phir usi connection par balls aati hain.

**Actual Project Implementation**

In `NativeStream.attach` — Inspect an upgrade for the wrong URL.

**Source Code Reference** — [`backend/src/sockets/native-stream.ts:62–63`](../../backend/src/sockets/native-stream.ts#L62-L63) · `NativeStream.attach`

**Code Snippet**

```ts
    server.on('upgrade', this.upgrade)
    this.timer = setInterval(() => {
```

**Why This Approach**

This avoids per-ball HTTP requests while requiring explicit connection lifecycle management.

**Follow-up Questions**

- **Why support Socket.IO and native WebSocket together?** Socket.IO supplies named events, acknowledgments, rooms and reconnection for React. The competition also requires a plain ball stream. Both use the HTTP server. Socket.IO leaves unrelated upgrades alone so the native handler can own /ws.
- **How do you constrain a public native stream?** The server accepts a narrowly defined read-only upgrade contract. It requires a valid match identifier, checks browser origin when supplied, rejects unexpected query keys and validates since as a safe nonnegative integer.

**Common Mistake** — Treating a normal GET as a persistent subscription.

## 08.02 · Why support Socket.IO and native WebSocket together?

**Difficulty** — Intermediate

**Interview Answer**

Socket.IO supplies named events, acknowledgments, rooms and reconnection for React. The competition also requires a plain ball stream. Both use the HTTP server. Socket.IO leaves unrelated upgrades alone so the native handler can own /ws. For example, a plain viewer sends an exclusive cursor in the URL, whereas the dashboard uses a room join acknowledgment and reconciles match state.

**Hinglish Explanation**

Transport common ho sakta hai par message protocol alag hai.

**Actual Project Implementation**

In `initializeSocketServer` — Identify which handler receives a Socket.IO upgrade.

**Source Code Reference** — [`backend/src/sockets/socket-server.ts:166–167`](../../backend/src/sockets/socket-server.ts#L166-L167) · `initializeSocketServer`

**Code Snippet**

```ts
    destroyUpgrade: false, // The native /ws handler owns other upgrade paths.
    cors: {
```

**Why This Approach**

The two clients use different protocols, so maintaining both requires separate interoperability tests.

**Follow-up Questions**

- **How do you constrain a public native stream?** The server accepts a narrowly defined read-only upgrade contract. It requires a valid match identifier, checks browser origin when supplied, rejects unexpected query keys and validates since as a safe nonnegative integer.
- **How does HTTP become a native WebSocket?** A client requests an HTTP upgrade on the existing server. The native handler checks the path, origin and parameters before handing the connection to ws. A successful connection can receive successive frames without new REST requests.

**Common Mistake** — Connecting a raw WebSocket client to a Socket.IO namespace.

## 08.03 · How do you constrain a public native stream?

**Difficulty** — Intermediate

**Interview Answer**

The server accepts a narrowly defined read-only upgrade contract. It requires a valid match identifier, checks browser origin when supplied, rejects unexpected query keys and validates since as a safe nonnegative integer. For testing I would check a malformed cursor, an unknown match and a second matchId parameter separately. They fail at different validation boundaries.

**Hinglish Explanation**

URL mein sirf allowed fields bhejo.

**Actual Project Implementation**

In `NativeStream.upgrade` — Try a repeated since parameter in a local test.

**Source Code Reference** — [`backend/src/sockets/native-stream.ts:83–84`](../../backend/src/sockets/native-stream.ts#L83-L84) · `NativeStream.upgrade`

**Code Snippet**

```ts
    if (url.split('?')[0] !== '/ws') return reject('404 Not Found')
    if (req.headers.origin !== undefined && !allowedOrigins().includes(req.headers.origin)) {
```

**Why This Approach**

Strict parsing removes ambiguous cursors and avoids arbitrary room subscriptions while retaining public viewing.

**Follow-up Questions**

- **What if two cards join the same match at once?** A socket tracks established subscriptions and unfinished join operations. An already joined match can be acknowledged immediately. A second request during validation awaits the stored promise and receives the same outcome.
- **Why support Socket.IO and native WebSocket together?** Socket.IO supplies named events, acknowledgments, rooms and reconnection for React. The competition also requires a plain ball stream. Both use the HTTP server. Socket.IO leaves unrelated upgrades alone so the native handler can own /ws.

**Common Mistake** — Using query parameters as proof of identity.

## 08.04 · What if two cards join the same match at once?

**Difficulty** — Intermediate

**Interview Answer**

A socket tracks established subscriptions and unfinished join operations. An already joined match can be acknowledged immediately. A second request during validation awaits the stored promise and receives the same outcome. I would delay the database lookup in a test and start a duplicate join. Both acknowledgments should describe the same final membership.

**Hinglish Explanation**

Pehla join pending ho toh doosra uska result wait kare.

**Actual Project Implementation**

In `initializeSocketServer` — Hold the existence check pending and request the same room twice.

**Source Code Reference** — [`backend/src/sockets/socket-server.ts:266–267`](../../backend/src/sockets/socket-server.ts#L266-L267) · `initializeSocketServer`

**Code Snippet**

```ts
      const pending = socket.data.matchJoinPromises.get(matchId)
      if (pending) {
```

**Why This Approach**

This avoids duplicate database checks and closes a window where simultaneous requests could evade limits.

**Follow-up Questions**

- **How are live room resources protected?** The server enforces an event budget and limits the number of rooms associated with a connection. It adds confirmed and pending subscriptions before admitting another match. Existing match IDs are checked against storage and leaving releases membership.
- **How do you constrain a public native stream?** The server accepts a narrowly defined read-only upgrade contract. It requires a valid match identifier, checks browser origin when supplied, rejects unexpected query keys and validates since as a safe nonnegative integer.

**Common Mistake** — Counting only successful joins against the limit.

## 08.05 · How are live room resources protected?

**Difficulty** — Intermediate

**Interview Answer**

The server enforces an event budget and limits the number of rooms associated with a connection. It adds confirmed and pending subscriptions before admitting another match. Existing match IDs are checked against storage and leaving releases membership. For example, nine joined rooms plus one pending lookup already consume a ten-room budget. Counting only acknowledged rooms would allow a burst through.

**Hinglish Explanation**

Pending join bhi capacity use karta hai.

**Actual Project Implementation**

In `initializeSocketServer` — Count nine joined rooms and one pending request against a limit of ten.

**Source Code Reference** — [`backend/src/sockets/socket-server.ts:278–279`](../../backend/src/sockets/socket-server.ts#L278-L279) · `initializeSocketServer`

**Code Snippet**

```ts
        env.SOCKET_MATCH_SUBSCRIPTION_LIMIT
      ) {
```

**Why This Approach**

This protects one process from runaway subscriptions but requires shared policy if scaled across servers.

**Follow-up Questions**

- **How are dead native clients removed?** A timer periodically marks a live peer unconfirmed and sends a ping. The pong handler restores its alive flag. A peer that remains unresponsive or is no longer open is terminated. The close path removes membership.
- **What if two cards join the same match at once?** A socket tracks established subscriptions and unfinished join operations. An already joined match can be acknowledged immediately. A second request during validation awaits the stored promise and receives the same outcome.

**Common Mistake** — Treating a socket limit as a global user limit.

## 08.06 · How are dead native clients removed?

**Difficulty** — Intermediate

**Interview Answer**

A timer periodically marks a live peer unconfirmed and sends a ping. The pong handler restores its alive flag. A peer that remains unresponsive or is no longer open is terminated. The close path removes membership. This health check tells me about the transport. I would separately check the match cursor to know whether the simulation is making progress.

**Hinglish Explanation**

Ping ka pong na aaye toh stale connection hatao.

**Actual Project Implementation**

In `NativeStream.attach` — Simulate a missing pong across two checks.

**Source Code Reference** — [`backend/src/sockets/native-stream.ts:69–70`](../../backend/src/sockets/native-stream.ts#L69-L70) · `NativeStream.attach`

**Code Snippet**

```ts
            peer.socket.ping()
          }
```

**Why This Approach**

Heartbeats clean up half-open connections that may never send a clean close frame.

**Follow-up Questions**

- **How do you replay while new balls arrive?** Register the peer for buffering and capture the committed upper bound before replay. A client at 40 and head 43 receives 41 through 43 from MongoDB. Concurrent 44 waits in pending until history finishes.
- **How are live room resources protected?** The server enforces an event budget and limits the number of rooms associated with a connection. It adds confirmed and pending subscriptions before admitting another match. Existing match IDs are checked against storage and leaving releases membership.

**Common Mistake** — Using recent cricket traffic as proof the viewer is alive.

## 08.07 · How do you replay while new balls arrive?

**Difficulty** — Advanced

**Interview Answer**

Register the peer for buffering and capture the committed upper bound before replay. A client at 40 and head 43 receives 41 through 43 from MongoDB. Concurrent 44 waits in pending until history finishes. The most important ordering detail is installing the buffer before reading the head. Otherwise a commit can fall into the time between those operations.

**Hinglish Explanation**

Pehle 43 tak purana data complete karo, 44 buffer mein rakho.

**Actual Project Implementation**

In `recover` — Draw the point where live events start buffering.

**Source Code Reference** — [`backend/src/sockets/native-stream.ts:33–34`](../../backend/src/sockets/native-stream.ts#L33-L34) · `recover`

**Code Snippet**

```ts
  const end = await highWater(id)
  const { socket } = peer
```

**Why This Approach**

Without a fixed high-water mark replay can chase a moving stream indefinitely or miss a transition.

**Follow-up Questions**

- **What prevents a race at the replay boundary?** The server drains pending entries sorted by sequence after reading history. A sequence present in both paths is ignored once the peer cursor has advanced. A gap causes a retryable closure instead of silently skipping ahead.
- **How are dead native clients removed?** A timer periodically marks a live peer unconfirmed and sends a ping. The pong handler restores its alive flag. A peer that remains unresponsive or is no longer open is terminated. The close path removes membership.

**Common Mistake** — Subscribing only after the history read.

## 08.08 · What prevents a race at the replay boundary?

**Difficulty** — Advanced

**Interview Answer**

The server drains pending entries sorted by sequence after reading history. A sequence present in both paths is ignored once the peer cursor has advanced. A gap causes a retryable closure instead of silently skipping ahead. The handoff contains no asynchronous wait while draining and switching modes. That keeps a new callback from interrupting the transition on the event loop.

**Hinglish Explanation**

Same ball database aur live dono se aaye toh ek baar bhejo.

**Actual Project Implementation**

In `recover` — Put the high-water ball in both history and pending.

**Source Code Reference** — [`backend/src/sockets/native-stream.ts:49–50`](../../backend/src/sockets/native-stream.ts#L49-L50) · `recover`

**Code Snippet**

```ts
  for (const [seq, data] of [...peer.pending!].sort(([a], [b]) => a - b)) send(peer, seq, data)
  peer.pending = undefined
```

**Why This Approach**

This gives ordered output per connection with explicit recovery after breaks.

**Follow-up Questions**

- **What happens when replay cannot keep up?** Pending live messages are bounded to avoid unbounded memory use. At 128 distinct pending sequences a new entry triggers a 1013 close. The send path also checks buffered bytes and replay can time out while waiting for capacity.
- **How do you replay while new balls arrive?** Register the peer for buffering and capture the committed upper bound before replay. A client at 40 and head 43 receives 41 through 43 from MongoDB. Concurrent 44 waits in pending until history finishes.

**Common Mistake** — Promising exactly-once delivery across disconnected sessions.

## 08.09 · What happens when replay cannot keep up?

**Difficulty** — Advanced

**Interview Answer**

Pending live messages are bounded to avoid unbounded memory use. At 128 distinct pending sequences a new entry triggers a 1013 close. The send path also checks buffered bytes and replay can time out while waiting for capacity. For manual testing I would resume from the last sequence the application actually processed. A server-side send alone does not acknowledge consumption.

**Hinglish Explanation**

Slow fan ka backlog bound rakho, baaki fans ko mat roko.

**Actual Project Implementation**

In `NativeStream.publish` — Hold a slow connection until the pending cap is reached.

**Source Code Reference** — [`backend/src/sockets/native-stream.ts:126–127`](../../backend/src/sockets/native-stream.ts#L126-L127) · `NativeStream.publish`

**Code Snippet**

```ts
        else if (peer.pending.size >= 128 && !peer.pending.has(seq)) peer.socket.close(1013, 'Replay overflow')
        else peer.pending.set(seq, data)
```

**Why This Approach**

A slow viewer reconnects from its own applied cursor without forcing all other viewers to wait.

**Follow-up Questions**

- **How does REST replay enforce continuity?** History is read in ascending sequence order using a cursor and a fixed upper bound. The query selects demo stream positions or local match positions as appropriate. If an expected next row is absent the generator fails rather than inventing a ball.
- **What prevents a race at the replay boundary?** The server drains pending entries sorted by sequence after reading history. A sequence present in both paths is ignored once the peer cursor has advanced. A gap causes a retryable closure instead of silently skipping ahead.

**Common Mistake** — Assuming send means the browser processed a frame.

## 08.10 · How does REST replay enforce continuity?

**Difficulty** — Advanced

**Interview Answer**

History is read in ascending sequence order using a cursor and a fixed upper bound. The query selects demo stream positions or local match positions as appropriate. If an expected next row is absent the generator fails rather than inventing a ball. A missing page after streaming has begun cannot safely be converted into a normal JSON error. The client should reject an incomplete response and retry.

**Hinglish Explanation**

Cursor ke baad exact next number chahiye.

**Actual Project Implementation**

In `replay` — Remove a row from a disposable fixture and observe the gap error.

**Source Code Reference** — [`backend/src/services/ball-stream.ts:51–55`](../../backend/src/services/ball-stream.ts#L51-L55) · `replay`

**Code Snippet**

```ts
    const rows = await query.limit(128).maxTimeMS(5000).lean()
    if (!rows.length) throw new AppError('Ball history unavailable', 503)
    for (const row of rows) {
      const seq = id === 'demo' ? row.streamSequence : row.sequenceNumber
      if (seq !== cursor + 1) throw new AppError('Ball sequence gap', 503)
```

**Why This Approach**

Keyset pages limit working memory but a full historical replay can still be expensive.

**Follow-up Questions**

- **How is React recovery different from native replay?** React coordinates room joins with REST snapshots and optional history repair. The room buffers incoming events during synchronization and tracks versions dropped during overflow. It sorts surviving events and rejects a snapshot too old to cover lost changes.
- **What happens when replay cannot keep up?** Pending live messages are bounded to avoid unbounded memory use. At 128 distinct pending sequences a new entry triggers a 1013 close. The send path also checks buffered bytes and replay can time out while waiting for capacity.

**Common Mistake** — Calling a bounded page a bounded total response.

## 08.11 · How is React recovery different from native replay?

**Difficulty** — Advanced

**Interview Answer**

React coordinates room joins with REST snapshots and optional history repair. The room buffers incoming events during synchronization and tracks versions dropped during overflow. It sorts surviving events and rejects a snapshot too old to cover lost changes. If the restored snapshot already covers the discarded events, newer versions can still be applied. Otherwise recovery must retry or indicate an incomplete view.

**Hinglish Explanation**

React ko balls ke saath match ki current state bhi chahiye.

**Actual Project Implementation**

In `createRoom` — Compare a dropped version with a newer snapshot.

**Source Code Reference** — [`frontend/src/services/match-subscription.service.ts:102–103`](../../frontend/src/services/match-subscription.service.ts#L102-L103) · `createRoom`

**Code Snippet**

```ts
      if (droppedVersion > match.matchVersion) throw new Error('Buffer overflow')
      const baseline = match.matchVersion
```

**Why This Approach**

The dashboard needs scores and other match state beyond individual delivery frames.

**Follow-up Questions**

- **What if a history page repeats or skips records?** Recovery keeps track of known event IDs and their sequence positions. A recognized older row can be skipped. A gap or conflicting identity fails continuity checks. Reconciliation can preserve current score while indicating incomplete history.
- **How does REST replay enforce continuity?** History is read in ascending sequence order using a cursor and a fixed upper bound. The query selects demo stream positions or local match positions as appropriate. If an expected next row is absent the generator fails rather than inventing a ball.

**Common Mistake** — Describing the React app as a direct /ws consumer.

## 08.12 · What if a history page repeats or skips records?

**Difficulty** — Advanced

**Interview Answer**

Recovery keeps track of known event IDs and their sequence positions. A recognized older row can be skipped. A gap or conflicting identity fails continuity checks. Reconciliation can preserve current score while indicating incomplete history. The key distinction is that a score snapshot can be authoritative even when the fan cannot see every earlier line. I would communicate that difference explicitly.

**Hinglish Explanation**

Total sahi ho sakta hai par timeline incomplete hai.

**Actual Project Implementation**

In `recoverHistory` — Send an ID twice with different sequence positions.

**Source Code Reference** — [`frontend/src/services/match-recovery.service.ts:31–32`](../../frontend/src/services/match-recovery.service.ts#L31-L32) · `recoverHistory`

**Code Snippet**

```ts
      if (ball.sequenceNumber !== cursor + 1 || (known != null && known !== ball.sequenceNumber)) {
        throw new Error('History gap')
```

**Why This Approach**

Displaying the latest total is useful even when individual deliveries remain uncertain.

**Follow-up Questions**

- **How do failed recoveries avoid an endless loop?** Recovery distinguishes a rejected join from a recoverable transient failure. Eligible attempts get at most two additional tries with exponential delays. Aborted work stops updating state. The hook also exposes manual refresh.
- **How is React recovery different from native replay?** React coordinates room joins with REST snapshots and optional history repair. The room buffers incoming events during synchronization and tracks versions dropped during overflow. It sorts surviving events and rejects a snapshot too old to cover lost changes.

**Common Mistake** — Filling gaps with fabricated dots.

## 08.13 · How do failed recoveries avoid an endless loop?

**Difficulty** — Advanced

**Interview Answer**

Recovery distinguishes a rejected join from a recoverable transient failure. Eligible attempts get at most two additional tries with exponential delays. Aborted work stops updating state. The hook also exposes manual refresh. When debugging I would first see whether the transport reconnected, then whether room membership succeeded, and finally whether the snapshot and history reconciled.

**Hinglish Explanation**

Socket connect ho sakta hai aur room sync phir bhi fail ho.

**Actual Project Implementation**

In `createRoom` — Separate retryable history failure from a negative room acknowledgment.

**Source Code Reference** — [`frontend/src/services/match-subscription.service.ts:123–124`](../../frontend/src/services/match-subscription.service.ts#L123-L124) · `createRoom`

**Code Snippet**

```ts
        timer = window.setTimeout(() => void attempt(signal, previous, retry + 1), 500 * 2 ** retry)
        return
```

**Why This Approach**

Transport reconnection and application recovery have distinct retry policies and failure states.

**Follow-up Questions**

- **What happens when the last viewer component unmounts?** The room service owns socket handlers for the subscription lifetime. Its teardown removes event callbacks and connection handlers, cancels synchronization and requests a leave when connected. Other rooms retain the shared transport.
- **What if a history page repeats or skips records?** Recovery keeps track of known event IDs and their sequence positions. A recognized older row can be skipped. A gap or conflicting identity fails continuity checks. Reconciliation can preserve current score while indicating incomplete history.

**Common Mistake** — Restarting the entire app on every error.

## 08.14 · What happens when the last viewer component unmounts?

**Difficulty** — Advanced

**Interview Answer**

The room service owns socket handlers for the subscription lifetime. Its teardown removes event callbacks and connection handlers, cancels synchronization and requests a leave when connected. Other rooms retain the shared transport. A short deferred teardown allows a StrictMode remount to reacquire the room. A later identity check avoids destroying a replacement subscription.

**Hinglish Explanation**

Ek match chhodne ke liye poora socket band mat karo.

**Actual Project Implementation**

In `createRoom` — Remove one subscriber while another stays mounted.

**Source Code Reference** — [`frontend/src/services/match-subscription.service.ts:155–156`](../../frontend/src/services/match-subscription.service.ts#L155-L156) · `createRoom`

**Code Snippet**

```ts
      events.forEach(name => socket.off(name, handlers[name]))
      socket.off('connect', join).off('disconnect', disconnected)
```

**Why This Approach**

This avoids accumulating listeners across route changes and avoids disconnecting unrelated consumers.

**Follow-up Questions**

- **How did you validate fifty viewers?** The local fixture checks every viewer against the expected ordered sequence and separately measures timing. Fifty viewers and 23 balls produced 1150 deliveries. Ten reconnecting viewers received 30 replays. Hosted testing used a smaller read-only window with 400 frames.
- **How do failed recoveries avoid an endless loop?** Recovery distinguishes a rejected join from a recoverable transient failure. Eligible attempts get at most two additional tries with exponential delays. Aborted work stops updating state. The hook also exposes manual refresh.

**Common Mistake** — Registering fresh event listeners inside every reconnect.

## 08.15 · How did you validate fifty viewers?

**Difficulty** — Advanced

**Interview Answer**

The local fixture checks every viewer against the expected ordered sequence and separately measures timing. Fifty viewers and 23 balls produced 1150 deliveries. Ten reconnecting viewers received 30 replays. Hosted testing used a smaller read-only window with 400 frames. The load fixture also measures time from the simulator and from commit separately. Those numbers answer different questions about the cost of producing a ball.

**Hinglish Explanation**

Har fan ki list check karo, sirf total count nahi.

**Actual Project Implementation**

In `it (fifty viewers, L32)` — Compare expected and actual arrays for each viewer.

**Source Code Reference** — [`backend/load/native.load.test.ts:136–137`](../../backend/load/native.load.test.ts#L136-L137) · `it (fifty viewers, L32)`

**Code Snippet**

```ts
    for (const v of viewers) expect(v.received).toEqual(expected)
    expect(Math.max(...live)).toBeLessThanOrEqual(1000)
```

**Why This Approach**

Counts alone could hide a duplicate replacing a missing delivery, so the full per-client sequence matters.

**Follow-up Questions**

- **How does HTTP become a native WebSocket?** A client requests an HTTP upgrade on the existing server. The native handler checks the path, origin and parameters before handing the connection to ws. A successful connection can receive successive frames without new REST requests.
- **What happens when the last viewer component unmounts?** The room service owns socket handlers for the subscription lifetime. Its teardown removes event callbacks and connection handlers, cancels synchronization and requests a leave when connected. Other rooms retain the shared transport.

**Common Mistake** — Quoting local timing as production latency.
