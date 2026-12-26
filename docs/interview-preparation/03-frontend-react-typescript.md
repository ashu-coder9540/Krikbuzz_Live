# React, TypeScript and Tailwind

[Study plan](00-study-roadmap.md) · [Next chapter](04-backend-node-express.md) · 14 questions

For a 30–90 second response, speak the answer and rationale together, then walk through the trace prompt using a concrete example.

## 03.01 · How is navigation organized?

**Difficulty** — Beginner

**Interview Answer**

React Router nests pages under one layout with guards for different access levels. Home and matches share a component while match detail takes an ID. Private history sits behind the protected route. For example, visiting the retired profile path returns home while private prediction history still requires an authenticated user.

**Hinglish Explanation**

Page badla toh bhi layout reuse hota hai.

**Actual Project Implementation**

In `App` — Try a guest visit to private history.

**Source Code Reference** — [`frontend/src/App.tsx:20–21`](../../frontend/src/App.tsx#L20-L21) · `App`

**Code Snippet**

```tsx
        <Route index element={<HomePage />} />
        <Route path="profile" element={<Navigate to="/" replace />} />
```

**Why This Approach**

Shared chrome stays mounted during client navigation.

**Follow-up Questions**

- **What decides where login lands?** The guest guard reacts to authenticated state and replaces the login history entry. It accepts specific internal destinations, including demo and admin, and falls back to home. Only the supported chat query is preserved.
- **How does a refresh restore the welcome message?** The token survives a reload in session storage while React state starts empty. AuthProvider checks the saved token and retrieves the user. Concurrent restorations can share a pending request. The greeting reads the restored name.

**Common Mistake** — Calling a route guard API security.

## 03.02 · What decides where login lands?

**Difficulty** — Beginner

**Interview Answer**

The guest guard reacts to authenticated state and replaces the login history entry. It accepts specific internal destinations, including demo and admin, and falls back to home. Only the supported chat query is preserved. For example, an external-looking return path goes home. A recognized match path can keep a chat tab without accepting an arbitrary query string.

**Hinglish Explanation**

Login ke baad allowed path hi kholo.

**Actual Project Implementation**

In `GuestRoute` — Try a return path beginning with two slashes.

**Source Code Reference** — [`frontend/src/components/GuestRoute.tsx:22–23`](../../frontend/src/components/GuestRoute.tsx#L22-L23) · `GuestRoute`

**Code Snippet**

```tsx
    /^\/(?:matches\/(?:demo|[a-f\d]{24})|my-predictions|admin)$/i.test(path) ? path : '/'
  const search = location.state?.from?.search === '?tab=chat' && destination.startsWith('/matches/') ? '?tab=chat' : ''
```

**Why This Approach**

One redirect owner avoids competing navigations and arbitrary external destinations.

**Follow-up Questions**

- **How does a refresh restore the welcome message?** The token survives a reload in session storage while React state starts empty. AuthProvider checks the saved token and retrieves the user. Concurrent restorations can share a pending request. The greeting reads the restored name.
- **How is navigation organized?** React Router nests pages under one layout with guards for different access levels. Home and matches share a component while match detail takes an ID. Private history sits behind the protected route.

**Common Mistake** — Trusting arbitrary redirect input.

## 03.03 · How does a refresh restore the welcome message?

**Difficulty** — Beginner

**Interview Answer**

The token survives a reload in session storage while React state starts empty. AuthProvider checks the saved token and retrieves the user. Concurrent restorations can share a pending request. The greeting reads the restored name. If restoration fails, the component must avoid showing someone else’s greeting. A successful logout also removes the user from the React state.

**Hinglish Explanation**

Refresh pe token bachta hai, naam server se aata hai.

**Actual Project Implementation**

In `restoreCurrentUser` — Remount with a valid token and a slow identity request.

**Source Code Reference** — [`frontend/src/context/AuthContext.tsx:21–22`](../../frontend/src/context/AuthContext.tsx#L21-L22) · `restoreCurrentUser`

**Code Snippet**

```tsx
  if (!restorationRequest) {
    restorationRequest = getCurrentUser().finally(() => {
```

**Why This Approach**

This avoids treating stale client profile data as proof of a valid session.

**Follow-up Questions**

- **Explain props versus local state using a match card.** The list owns visibility tracking and passes each card a match and a subscription decision. The match ID supplies a stable React key. The parent decides which cards qualify as the visible set changes.
- **What decides where login lands?** The guest guard reacts to authenticated state and replaces the login history entry. It accepts specific internal destinations, including demo and admin, and falls back to home. Only the supported chat query is preserved.

**Common Mistake** — Saving an extra permanent username.

## 03.04 · Explain props versus local state using a match card.

**Difficulty** — Beginner

**Interview Answer**

The list owns visibility tracking and passes each card a match and a subscription decision. The match ID supplies a stable React key. The parent decides which cards qualify as the visible set changes. If I reorder the match list, the identity should travel with the match. An index key could preserve local state for the wrong fixture.

**Hinglish Explanation**

Parent list decide karti hai kaunsa card live rahega.

**Actual Project Implementation**

In `Results` — Reorder cards and track identity by match ID.

**Source Code Reference** — [`frontend/src/pages/HomePage.tsx:53–54`](../../frontend/src/pages/HomePage.tsx#L53-L54) · `Results`

**Code Snippet**

```tsx
        {items.map(item => <MatchCard key={item._id} item={item} subscribe={subscribed.includes(item._id)} stale={!!error} />)}
      </div>
```

**Why This Approach**

Keeping the budget at list level prevents independent cards from all subscribing.

**Follow-up Questions**

- **How does scrolling affect socket work?** IntersectionObserver tracks visible cards and the list applies a subscription budget of six. The featured match uses part of the budget. Without observer support active matches can still qualify. Cleanup disconnects the observer.
- **How does a refresh restore the welcome message?** The token survives a reload in session storage while React state starts empty. AuthProvider checks the saved token and retrieves the user. Concurrent restorations can share a pending request. The greeting reads the restored name.

**Common Mistake** — Using array positions as persistent identities.

## 03.05 · How does scrolling affect socket work?

**Difficulty** — Intermediate

**Interview Answer**

IntersectionObserver tracks visible cards and the list applies a subscription budget of six. The featured match uses part of the budget. Without observer support active matches can still qualify. Cleanup disconnects the observer. I would measure actual joined rooms as the user scrolls, including the featured match, before claiming the page respects its budget.

**Hinglish Explanation**

Screen ke bahar ke cards par kam kaam karo.

**Actual Project Implementation**

In `Results` — Scroll a seventh live card into view.

**Source Code Reference** — [`frontend/src/pages/HomePage.tsx:23–24`](../../frontend/src/pages/HomePage.tsx#L23-L24) · `Results`

**Code Snippet**

```tsx
    const observer = new IntersectionObserver(entries => {
      setVisible(previous => {
```

**Why This Approach**

This bounds event processing while offscreen cards can temporarily show older data.

**Follow-up Questions**

- **What if a slow response arrives after a filter change?** The loading effect owns an AbortController and checks its signal before updating state. Cleanup cancels obsolete work. Refresh also skips a hidden document or a busy resource. The UI can retain prior data on an error.
- **Explain props versus local state using a match card.** The list owns visibility tracking and passes each card a match and a subscription decision. The match ID supplies a stable React key. The parent decides which cards qualify as the visible set changes.

**Common Mistake** — Equating six rooms with six connections.

## 03.06 · What if a slow response arrives after a filter change?

**Difficulty** — Intermediate

**Interview Answer**

The loading effect owns an AbortController and checks its signal before updating state. Cleanup cancels obsolete work. Refresh also skips a hidden document or a busy resource. The UI can retain prior data on an error. For example, if a slow live listing arrives after switching to completed matches, it should never replace the newer listing.

**Hinglish Explanation**

Purana request late aaye toh naya filter overwrite na ho.

**Actual Project Implementation**

In `useResource` — Switch from Live to Completed before the response arrives.

**Source Code Reference** — [`frontend/src/hooks/useMatches.ts:37–38`](../../frontend/src/hooks/useMatches.ts#L37-L38) · `useResource`

**Code Snippet**

```ts
      controller.abort()
      window.clearInterval(timer)
```

**Why This Approach**

Cancellation reduces wasted requests and guards prevent stale completion from overwriting newer results.

**Follow-up Questions**

- **How do you distinguish loading, empty and failed results?** An absent response and a completed response with zero rows have different meanings. The component chooses a skeleton before data arrives, an error with retry on failure and a separate empty state for successful empty listings.
- **How does scrolling affect socket work?** IntersectionObserver tracks visible cards and the list applies a subscription budget of six. The featured match uses part of the budget. Without observer support active matches can still qualify. Cleanup disconnects the observer.

**Common Mistake** — Relying only on response order.

## 03.07 · How do you distinguish loading, empty and failed results?

**Difficulty** — Intermediate

**Interview Answer**

An absent response and a completed response with zero rows have different meanings. The component chooses a skeleton before data arrives, an error with retry on failure and a separate empty state for successful empty listings. I would simulate a failed first request followed by a successful retry with no matches and check the UI transitions through both states.

**Hinglish Explanation**

Blank list ka matlab hamesha zero matches nahi hai.

**Actual Project Implementation**

In `Results` — Compare a 500 response with a successful empty list.

**Source Code Reference** — [`frontend/src/pages/HomePage.tsx:44–45`](../../frontend/src/pages/HomePage.tsx#L44-L45) · `Results`

**Code Snippet**

```tsx
    {error && <ErrorState message={error} retry={retry} />}
    {!data && !error && <Skeleton />}
```

**Why This Approach**

A fan can tell whether to retry or choose another filter.

**Follow-up Questions**

- **Why use useSyncExternalStore?** The source of live state is a room outside React. React needs a stable subscription and a way to read its current snapshot. The hook memoizes subscribe with socket, normalized ID and scorecard need. A change notification makes React read the room again.
- **What if a slow response arrives after a filter change?** The loading effect owns an AbortController and checks its signal before updating state. Cleanup cancels obsolete work. Refresh also skips a hidden document or a busy resource. The UI can retain prior data on an error.

**Common Mistake** — Showing an empty result while fetching.

## 03.08 · Why use useSyncExternalStore?

**Difficulty** — Intermediate

**Interview Answer**

The source of live state is a room outside React. React needs a stable subscription and a way to read its current snapshot. The hook memoizes subscribe with socket, normalized ID and scorecard need. A change notification makes React read the room again. The subscription callback and snapshot reader have different jobs. A notification tells React to read again, while the reader returns the shared room view.

**Hinglish Explanation**

Store update bolta hai, React fresh snapshot padhta hai.

**Actual Project Implementation**

In `useLiveMatch` — Open two subscribers for the same normalized ID.

**Source Code Reference** — [`frontend/src/hooks/useLiveMatch.ts:8–9`](../../frontend/src/hooks/useLiveMatch.ts#L8-L9) · `useLiveMatch`

**Code Snippet**

```ts
  const listen = useCallback((notify: () => void) => subscribe(socket, id, notify, withCard), [socket, id, withCard])
  const view = useSyncExternalStore(listen, () => readRoom(id))
```

**Why This Approach**

This avoids duplicating a state machine in every scoreboard.

**Follow-up Questions**

- **What does StrictMode expose in this app?** Development remounts make incomplete cleanup visible as repeated notifications or reconnects. SocketProvider removes named socket and manager handlers and disconnects during cleanup. I would compare listener counts before and after remount.
- **How do you distinguish loading, empty and failed results?** An absent response and a completed response with zero rows have different meanings. The component chooses a skeleton before data arrives, an error with retry on failure and a separate empty state for successful empty listings.

**Common Mistake** — Returning a new snapshot on every read.

## 03.09 · What does StrictMode expose in this app?

**Difficulty** — Intermediate

**Interview Answer**

Development remounts make incomplete cleanup visible as repeated notifications or reconnects. SocketProvider removes named socket and manager handlers and disconnects during cleanup. I would compare listener counts before and after remount. A typical symptom is one notification on the first visit and two after navigating back. I would reproduce that sequence before changing the effect.

**Hinglish Explanation**

Setup jitni baar ho utni baar cleanup bhi ho.

**Actual Project Implementation**

In `SocketProvider` — Mount twice and count connect_error callbacks.

**Source Code Reference** — [`frontend/src/context/SocketProvider.tsx:77–80`](../../frontend/src/context/SocketProvider.tsx#L77-L80) · `SocketProvider`

**Code Snippet**

```tsx
      socket.off('connect', connected).off('disconnect', disconnected).off('connect_error', failed)
        .off('auth:expired', expired)
      socket.io.off('open', opening).off('reconnect_attempt', reconnecting).off('reconnect_failed', exhausted)
      socket.disconnect()
```

**Why This Approach**

Precise removal lets other consumers keep their own listeners.

**Follow-up Questions**

- **Where is the bearer token attached?** A shared Axios interceptor centralizes request credentials. It reads the token when a request is sent. The client tracks authenticated requests and handles session expiry separately from login errors.
- **Why use useSyncExternalStore?** The source of live state is a room outside React. React needs a stable subscription and a way to read its current snapshot. The hook memoizes subscribe with socket, normalized ID and scorecard need. A change notification makes React read the room again.

**Common Mistake** — Removing all listeners on a shared socket.

## 03.10 · Where is the bearer token attached?

**Difficulty** — Intermediate

**Interview Answer**

A shared Axios interceptor centralizes request credentials. It reads the token when a request is sent. The client tracks authenticated requests and handles session expiry separately from login errors. I would test an expired session separately from an incorrect password because both may return an authentication error but should trigger different behavior.

**Hinglish Explanation**

Har component mein token header repeat nahi karna.

**Actual Project Implementation**

In `api` — Inspect the header name without printing its value.

**Source Code Reference** — [`frontend/src/services/api.ts:22–23`](../../frontend/src/services/api.ts#L22-L23) · `api`

**Code Snippet**

```ts
api.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  if (!authEntryPattern.test(config.url ?? '')) {
```

**Why This Approach**

Centralization keeps components unaware of header formatting but requires careful handling of late failures.

**Follow-up Questions**

- **What does a union type buy you?** The grade union lists terminal outcomes including adjacent and void. Pending belongs to the broader pick status. I can design a result component around that distinction and add an exhaustive check when introducing a new grade.
- **What does StrictMode expose in this app?** Development remounts make incomplete cleanup visible as repeated notifications or reconnects. SocketProvider removes named socket and manager handlers and disconnects during cleanup. I would compare listener counts before and after remount.

**Common Mistake** — Logging credentials to inspect a request.

## 03.11 · What does a union type buy you?

**Difficulty** — Intermediate

**Interview Answer**

The grade union lists terminal outcomes including adjacent and void. Pending belongs to the broader pick status. I can design a result component around that distinction and add an exhaustive check when introducing a new grade. For example, an adjacent pick should display earned points but should not appear in the exact-correct count. A generic truthy success check loses that distinction.

**Hinglish Explanation**

Pending aur final grade ko type se alag rakho.

**Actual Project Implementation**

In `Grade` — Add a proposed grade and identify each renderer to update.

**Source Code Reference** — [`frontend/src/types/prediction.types.ts:2–3`](../../frontend/src/types/prediction.types.ts#L2-L3) · `Grade`

**Code Snippet**

```ts
export type Grade = 'CORRECT' | 'ADJACENT' | 'INCORRECT' | 'VOID'
export type PickStatus = 'PENDING' | Grade
```

**Why This Approach**

This gives compile-time feedback while API responses still need runtime trust boundaries.

**Follow-up Questions**

- **Why combine two clocks for the countdown?** A wall clock can jump after synchronization or a user adjustment. The hook keeps an earlier deadline and a monotonic cutoff. It derives remaining time from the smaller difference and clamps negative values to zero.
- **Where is the bearer token attached?** A shared Axios interceptor centralizes request credentials. It reads the token when a request is sent. The client tracks authenticated requests and handles session expiry separately from login errors.

**Common Mistake** — Counting adjacent as correct.

## 03.12 · Why combine two clocks for the countdown?

**Difficulty** — Intermediate

**Interview Answer**

A wall clock can jump after synchronization or a user adjustment. The hook keeps an earlier deadline and a monotonic cutoff. It derives remaining time from the smaller difference and clamps negative values to zero. After a background tab resumes, I want one fresh calculation from the deadline rather than replaying a long series of missed timer callbacks.

**Hinglish Explanation**

Clock peeche karne se extra time nahi milna chahiye.

**Actual Project Implementation**

In `useCountdown` — Move the wall clock backward during one opportunity.

**Source Code Reference** — [`frontend/src/hooks/useCountdown.ts:14–15`](../../frontend/src/hooks/useCountdown.ts#L14-L15) · `useCountdown`

**Code Snippet**

```ts
      const left = Math.max(0, Math.ceil(Math.min(end - Date.now(), cutoff - performance.now())))
      setRemaining(old => Math.min(old, left))
```

**Why This Approach**

This can shorten the display but cannot grant extra server time.

**Follow-up Questions**

- **How would you check a long user name on mobile?** I would test the home heading at narrow widths with a long unbroken name. The page uses wrapping flex layout, responsive typography and a greeting limited to the home route. I would verify the filter controls remain usable.
- **What does a union type buy you?** The grade union lists terminal outcomes including adjacent and void. Pending belongs to the broader pick status. I can design a result component around that distinction and add an exhaustive check when introducing a new grade.

**Common Mistake** — Treating a visible button as proof of eligibility.

## 03.13 · How would you check a long user name on mobile?

**Difficulty** — Intermediate

**Interview Answer**

I would test the home heading at narrow widths with a long unbroken name. The page uses wrapping flex layout, responsive typography and a greeting limited to the home route. I would verify the filter controls remain usable. I would check both the home route and the matches route because they reuse the same page but only home should show the greeting.

**Hinglish Explanation**

Lamba naam filters ko screen ke bahar na bheje.

**Actual Project Implementation**

In `HomePage` — Test at 375px with an unbroken name.

**Source Code Reference** — [`frontend/src/pages/HomePage.tsx:81–82`](../../frontend/src/pages/HomePage.tsx#L81-L82) · `HomePage`

**Code Snippet**

```tsx
          <p className="mb-1 text-base font-semibold text-accent-400 [overflow-wrap:anywhere] sm:text-lg">
            Welcome, {user.name}! <span aria-hidden="true">👋</span>
```

**Why This Approach**

Normal content should reflow without forcing page-level horizontal scrolling.

**Follow-up Questions**

- **How can the UI detect a missing ball?** The reducer compares the incoming sequence with the last contiguous delivery. A jump sets a resync flag. A score update and a history event may cover the same ball, so separate cursors track score and delivery completeness.
- **Why combine two clocks for the countdown?** A wall clock can jump after synchronization or a user adjustment. The hook keeps an earlier deadline and a monotonic cutoff. It derives remaining time from the smaller difference and clamps negative values to zero.

**Common Mistake** — Testing only a short name at desktop width.

## 03.14 · How can the UI detect a missing ball?

**Difficulty** — Intermediate

**Interview Answer**

The reducer compares the incoming sequence with the last contiguous delivery. A jump sets a resync flag. A score update and a history event may cover the same ball, so separate cursors track score and delivery completeness. A practical test delivers a newer score before the missing ball, then replays the missing history and checks that no run is counted twice.

**Hinglish Explanation**

Score latest hai phir bhi beech ki ball missing ho sakti hai.

**Actual Project Implementation**

In `applyEvent` — Apply a score at 12 with delivery history ending at 10.

**Source Code Reference** — [`frontend/src/utils/liveMatchReducer.ts:74–75`](../../frontend/src/utils/liveMatchReducer.ts#L74-L75) · `applyEvent`

**Code Snippet**

```ts
    needsResync: match.needsResync || (seq !== null && seq > match.lastContiguousSequence + 1)
      || (seq === null && version > match.matchVersion + 1),
```

**Why This Approach**

This preserves evidence that a history repair is needed even if the total looks current.

**Follow-up Questions**

- **How is navigation organized?** React Router nests pages under one layout with guards for different access levels. Home and matches share a component while match detail takes an ID. Private history sits behind the protected route.
- **How would you check a long user name on mobile?** I would test the home heading at narrow widths with a long unbroken name. The page uses wrapping flex layout, responsive typography and a greeting limited to the home route. I would verify the filter controls remain usable.

**Common Mistake** — Advancing every cursor on any message.
