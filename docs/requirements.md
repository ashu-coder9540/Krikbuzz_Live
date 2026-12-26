
# Krikbuzz Live - A Live Cricket Match Centre with AI

## 1. Project Overview

Krikbuzz Live is a real-time cricket match centre that
allows users to follow cricket matches, receive live
score updates, read ball-by-ball commentary, participate
in predictions, interact with other fans and access
AI-powered cricket insights.

The application should demonstrate real-time communication,
event-driven architecture, secure authentication,
concurrency handling, persistent storage and AI integration.

## 2. Source of Truth

The original recruitment challenge is the primary source
of truth for all mandatory requirements.

This document is a working implementation specification.

Exact API paths, request/response formats, numerical limits,
prediction rules and evaluation conditions must be verified
against the original challenge before implementation.

Do not silently replace original challenge requirements
with proposed implementation decisions.

## 3. Project Objectives

- Build a responsive cricket match dashboard.
- Provide real-time ball-by-ball match updates.
- Support multiple concurrent users.
- Implement a cricket match simulation engine.
- Implement predictions and leaderboards.
- Enable real-time fan chat.
- Generate grounded AI commentary and match insights.
- Maintain consistent match state across connected clients.
- Deploy a functional and publicly accessible application.

## 4. Technology Stack

### Frontend

- React.js
- TypeScript
- Vite
- Tailwind CSS
- React Router DOM
- Axios
- Socket.IO Client
- Recharts
- Lucide React

### Backend

- Node.js
- Express.js
- TypeScript
- Socket.IO
- Mongoose
- Zod
- JWT
- bcrypt

### Database

- MongoDB Atlas

### Artificial Intelligence

- Gemini API
- Backend-based AI integration
- Structured match context
- AI response validation and fallback handling

### Testing

- Vitest or Jest
- Supertest
- Postman
- Socket.IO Client for integration testing

### Deployment

- Frontend: Vercel
- Backend: Render or Railway
- Database: MongoDB Atlas
- Version control: Git and GitHub

The selected stack is a proposed implementation choice.
Follow any conflicting mandatory challenge restrictions.

## 5. User Roles

### Fan

- Register and login.
- Browse available matches.
- View live match scores.
- Read ball-by-ball commentary.
- Submit predictions.
- View leaderboard.
- Participate in live chat.
- Access AI-powered match insights.

### Admin

- Create and manage matches.
- Start, pause or stop match simulation.
- Manage match events.
- Moderate inappropriate chat messages.
- Access protected administrative functionality.

## 6. Functional Requirements

### M1 - Authentication and Authorization

Implement secure user authentication.

Requirements:

- User registration.
- User login.
- Password hashing using bcrypt.
- JWT-based authentication.
- Protected API routes.
- Role-based access control.
- Input validation.
- Duplicate email prevention.
- Secure error handling.
- Logout functionality.

Public registration must not allow users to assign
themselves administrative privileges.

Acceptance criteria:

- Users can register and login successfully.
- Invalid credentials are rejected.
- Unauthorized users cannot access protected routes.
- Fans cannot access admin-only functionality.
- Passwords are never stored in plain text.

### M2 - Cricket Match Engine and Live Feed

Implement a configurable cricket match simulator.

The simulator should generate ball-by-ball cricket events.

Match data should include:

- Match ID.
- Team names.
- Player details.
- Match format.
- Current innings.
- Total runs.
- Wickets.
- Overs.
- Current batsmen.
- Current bowler.
- Target score.
- Match status.
- Match result.

Ball outcomes should support:

- Dot ball.
- Single.
- Double.
- Triple.
- Four.
- Six.
- Wicket.
- Wide.
- No-ball.

Implement cricket scoring rules:

- Six legal deliveries complete an over.
- Wides and no-balls do not count as legal deliveries.
- Strike rotation must be handled correctly.
- Innings must end according to match rules.
- Chasing innings must end when the target is reached.
- Completed matches must stop generating events.

### Always-live demo

Serve a stable public match named `demo` on startup. Display simulated cricket
prominently with a Watch Live action. The custom engine must commit a delivery
at least every three seconds in normal operation, including innings and cycle
boundaries. A completed cycle remains immutable. Start a fresh internal Match
and continue the global stream sequence without reusing an event number.
Recover the latest cycle on restart. Ordinary simulation controls cannot stop
or reset the demo. Preserve existing predictions under their original match IDs.

### Ball event fields

Every ball event must contain:

- Unique event ID.
- Match ID.
- Innings number.
- Sequence number.
- Over and ball information.
- Batsman and bowler.
- Runs scored.
- Extras.
- Wicket information.
- Updated match score.
- Timestamp.

Persist events before broadcasting them.

Prevent duplicate events and multiple active simulators
for the same match.

Simulation interval must be configurable and must follow
the original challenge requirements.

Acceptance criteria:

- A complete match can be simulated.
- Cricket scores remain consistent.
- Ball events are persisted.
- Historical events can be retrieved.
- Completed matches stop generating events.

### M3 - Real-Time Communication

The competition requires a public native WebSocket at
`/ws?matchId=demo&since=0` and HTTP recovery at
`GET /api/matches/:id/balls?since=0` returning `{"balls":[...]}`.
Send each committed delivery as a JSON ball with type `ball` and integer
`seq`. Replay every sequence above the cursor in order before switching
to live delivery. Keep the demo sequence increasing across cycles.
All 50 connected viewers must receive each live ball within one second.
See [protocol and local measurements](socket-api.md#native-websocket).

Retain Socket.IO for existing dashboard updates and authenticated events.

Requirements:

- Match-specific socket rooms.
- Live score updates.
- Ball-by-ball event broadcasting.
- Live commentary updates.
- Real-time prediction updates.
- Real-time leaderboard updates.
- Real-time fan chat.
- Connection status indicators.
- Automatic reconnection.
- Missed-event recovery.
- Duplicate event prevention.

Use monotonically increasing event sequence numbers.

When a client reconnects:

1. Identify the last successfully processed sequence.
2. Retrieve missed events or a consistent state snapshot.
3. Apply missing events in the correct order.
4. Resume live updates.
5. Ignore already processed events.

The backend must remain the source of truth.

Acceptance criteria:

- Multiple clients receive consistent match updates.
- Users do not need to refresh the browser.
- Reconnecting clients recover missed updates.
- Events are not applied more than once.
- Socket listeners are cleaned up correctly.

### M4 - Prediction System and Leaderboard

Authenticated fans may submit one runs bucket per match cycle, innings
and over. Use 1-based overs and buckets `0-5`, `6-10`, `11+`. Lock before
the first delivery attempt, including wides and no-balls. Count all runs
and extras through six legal deliveries. Award 10 for an exact bucket,
3 for an adjacent bucket and 0 otherwise. Void incomplete overs for 0.
The competition leaderboard includes only these picks. Match winner
and next-ball predictions remain additional features.

See the [M4 API](api.md#competition-over-buckets).

Each prediction should contain:

- Prediction ID.
- User ID.
- Match ID.
- Target event ID, sequence or innings and over.
- Selected prediction.
- Submission timestamp.
- Lock deadline.
- Prediction status.
- Awarded points.

Prediction lifecycle:

- OPEN
- LOCKED
- RESOLVED

Requirements:

- Open prediction windows before relevant events.
- Lock predictions using server-side deadlines.
- Reject late predictions.
- Prevent duplicate predictions.
- Resolve predictions using actual match events.
- Award points according to configured scoring rules.
- Prevent double settlement.
- Update leaderboard automatically.
- Persist prediction history.

Use database uniqueness constraints and atomic operations
where necessary to prevent race conditions.

Do not trust frontend timers for prediction validation.

Leaderboard should display:

- Rank.
- Username.
- Total points.
- Correct predictions.
- Total predictions.
- Prediction accuracy, if required.

Acceptance criteria:

- Valid predictions are accepted.
- Late predictions are rejected.
- Duplicate predictions are rejected.
- Correct predictions receive points.
- Repeated settlement does not award duplicate points.
- Leaderboard updates correctly.

### M5 - Real-Time Fan Chat

Create a dedicated chat room for each match.

Requirements:

- Authenticated message submission.
- Real-time message broadcasting.
- Match-specific chat rooms.
- Persistent chat history.
- Username and timestamp display.
- Message length validation.
- Rate limiting.
- Spam prevention.
- Inappropriate content moderation.
- Safe rendering of user-generated content.

M5 is implemented for one backend process. Limit fans to five messages per ten seconds.
Reject AI-flagged abuse with HTTP 422. Never publish a message if moderation
is unavailable.

Acceptance criteria:

- Users in the same match room can exchange messages.
- Messages are not broadcast to unrelated match rooms.
- Chat history is available after refresh.
- Invalid or abusive messages are handled appropriately.
- Excessive message submission is rate limited.

### M6 - AI-Powered Features

Use the [shared backend Gemini service](ai-integration-design.md).
Revised Step 5 implements only its configuration, typed generation,
resource limits, validation and failure policies. Revised Steps 6-10 connect the features below.

#### M6(a) - Mandatory AI Commentary

Generate commentary for every committed ball from that delivery's
authoritative data only. Never delay the live feed. Retain factual engine
commentary when generation fails.

Example input:

- Batsman: Virat Kohli
- Bowler: Mitchell Starc
- Runs: 6
- Over: 16.3
- Score: 162/4

Example output:

Kohli hits a massive six, taking India to 162/4.

#### G2 - Optional innings summary

Generate summaries based on persisted match events.

Summaries may include:

- Current match situation.
- Recent important events.
- Batting and bowling performances.
- Required run rate.
- Match momentum.
- Important turning points.

#### M6(b) - Mandatory Ask the Match AI

Allow users to ask questions about the current match.

Example questions:

- What happened in the previous over?
- Who is the highest run scorer?
- Why is India in a strong position?
- What is the required run rate?
- How many wickets are remaining?

#### AI Guardrails

- Ground responses in actual match data.
- Never invent scores, players or events.
- Calculate numerical statistics using backend logic.
- Provide relevant match context to the AI model.
- Treat chat messages and user prompts as untrusted input.
- Do not expose secrets or internal instructions.
- Reject or redirect unrelated questions where appropriate.
- Handle missing information honestly.
- Implement request timeouts.
- Implement caching where appropriate.
- Handle API rate limits.
- Provide fallback responses when AI is unavailable.
- AI failures must not interrupt live match simulation.

Acceptance criteria:

- AI commentary reflects actual match events.
- AI answers are grounded in stored match data.
- Incorrect or unavailable information is not fabricated.
- The application continues working when the AI API fails.

### M7 - Product Quality

The application must provide a professional,
responsive and accessible user experience.

Requirements:

- Responsive desktop and mobile layouts.
- Consistent design system.
- Clear navigation.
- Loading indicators.
- Empty states.
- Error states.
- Connection status.
- Accessible form labels.
- Keyboard-accessible controls.
- Appropriate color contrast.
- Meaningful error messages.
- Reusable frontend components.

## 7. Proposed Additional Features

Implement only after mandatory requirements are complete.

- Match analytics charts.
- Run rate comparison.
- Partnership statistics.
- Win probability estimates.
- Prediction accuracy charts.
- Dark and light themes.
- Push notifications.
- PWA support.
- Voice-based AI interaction.
- Redis caching.
- Docker containerization.

Do not present illustrative win probabilities as
validated statistical predictions.

## 8. Database Design

### Users Collection

- _id
- name
- email
- passwordHash
- role
- createdAt
- updatedAt

Indexes:

- Unique email.

### Teams Collection

- _id
- name
- shortName
- logo
- players

### Players Collection

- _id
- name
- teamId
- role
- battingStyle
- bowlingStyle

### Matches Collection

- _id
- teamA
- teamB
- format
- status
- currentInnings
- innings
- target
- currentSequence
- winner
- startedAt
- completedAt
- createdAt
- updatedAt

### BallEvents Collection

- _id
- matchId
- innings
- sequence
- over
- ball
- batsmanId
- bowlerId
- runs
- extras
- isLegalDelivery
- isWicket
- scoreSnapshot
- commentary
- createdAt

Indexes:

- Unique compound index on matchId and sequence.

### Predictions Collection

- _id
- userId
- matchId
- targetSequence
- selectedOption
- status
- points
- submittedAt
- lockDeadline
- resolvedAt

Indexes:

- Unique compound index on userId, matchId and
  targetSequence for one prediction per event.

### Messages Collection

- _id
- userId
- matchId
- content
- moderationStatus
- createdAt

### AISummaries Collection

- _id
- matchId
- eventSequence
- summary
- createdAt

### Leaderboard Collection (Optional)

- _id
- userId
- matchId
- totalPoints
- correctPredictions
- totalPredictions
- updatedAt

Use either derived leaderboard results or a consistently
maintained leaderboard projection.

## 9. Proposed REST API Contracts

IMPORTANT:

See the [REST reference](api.md) for exact request bodies, envelopes and access rules.

### Health

GET /api/health

### Authentication

POST /api/auth/signup
POST /api/auth/register
POST /api/auth/login
GET /api/auth/me

### Matches

GET /api/matches
GET /api/matches/:matchId
POST /api/matches
POST /api/matches/:matchId/start
POST /api/matches/:matchId/pause
POST /api/matches/:matchId/cancel
POST /api/matches/:matchId/simulate

### Match Events

GET /api/matches/:matchId/balls
GET /api/matches/:matchId/balls?since=10
GET /api/matches/:matchId/scorecard

### Predictions

POST /api/matches/:matchId/predictions
GET /api/matches/:matchId/prediction-opportunities
GET /api/predictions/me

### Leaderboard

GET /api/matches/:matchId/leaderboard

### Chat

GET /api/matches/:matchId/chat
POST /api/matches/:matchId/chat

### Artificial Intelligence

GET /api/matches/:matchId/highlights?innings=1
POST /api/matches/:matchId/ask

### Proposed API Response Format

Success:

{
  "success": true,
  "message": "Operation successful",
  "data": {}
}

Error:

{
  "success": false,
  "message": "Operation failed",
  "errors": []
}

Follow the original challenge response format if specified.

## 10. Proposed Socket.IO Events

### Client to Server

- match:join
- match:leave
- chat:send
- prediction:submit

### Server to Client

- match:state
- match:started
- ball:update
- score:update
- commentary:update
- prediction:opened
- prediction:locked
- prediction:resolved
- leaderboard:update
- chat:message
- ai:summary
- match:completed
- error

Validate socket authentication, authorization and payloads.

Use acknowledgements for client actions where appropriate.

Verify event names against the original challenge.

## 11. Frontend Pages

### Home Page

- Application branding.
- Live matches.
- Upcoming matches.
- Completed matches.
- Match cards.
- Navigation.

### Authentication Pages

- Login.
- Registration.

### Live Match Page

- Team names and logos.
- Current score.
- Overs and wickets.
- Current run rate.
- Required run rate.
- Batting and bowling scorecard.
- Recent deliveries.
- Ball-by-ball commentary.
- Prediction panel.
- Live chat.
- AI match summary.
- Ask Match AI.

### Leaderboard Page

- User rankings.
- Total points.
- Correct predictions.
- Prediction history.

### Admin Dashboard

- Match creation.
- Match management.
- Simulator controls.
- Chat moderation.
- Match status.

## 12. UI Design Guidelines

Theme:

- Dark navy background.
- Green accent color.
- White and muted gray text.
- Consistent cards and rounded corners.
- Clear cricket score typography.
- Red indicators for live status.
- Minimal unnecessary animations.

Desktop layout:

- Left: Match navigation and scorecard.
- Center: Live match information and commentary.
- Right: Predictions, leaderboard and fan chat.

Mobile layout:

- Single-column responsive layout.
- Tabs for scorecard, commentary, predictions and chat.
- Accessible navigation and touch controls.

## 13. Project Architecture

krikbuzz-live/
  .github/
    copilot-instructions.md
  docs/
    requirements.md
    roadmap.md
  frontend/
    src/
      components/
      pages/
      hooks/
      context/
      services/
      types/
      utils/
      App.tsx
      main.tsx
  backend/
    src/
      config/
      controllers/
      models/
      routes/
      middleware/
      services/
      sockets/
      simulator/
      validators/
      types/
      utils/
      app.ts
      server.ts
    tests/
  .gitignore
  README.md

Use a modular monolith architecture.

Do not introduce microservices unless required.

## 14. Security Requirements

- Hash passwords using bcrypt.
- Store secrets in environment variables.
- Never commit .env files.
- Validate REST and socket payloads.
- Configure restricted CORS origins.
- Protect admin routes.
- Apply rate limiting.
- Sanitize or safely render user-generated content.
- Prevent unauthorized match modifications.
- Prevent prediction manipulation.
- Prevent duplicate event processing.
- Never expose AI API keys to the frontend.
- Avoid logging credentials or tokens.
- Use HTTPS in production.

## 15. Environment Variables

Backend .env.example:

PORT=5000
NODE_ENV=development
MONGODB_URI=
JWT_SECRET=
JWT_EXPIRES_IN=1d
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.1-flash-lite
AI_COMMENTARY_BATCH_MS=6000
AI_ENABLED=false
AI_TIMEOUT_MS=5000
AI_MAX_CONCURRENT_REQUESTS=3
CLIENT_URL=http://localhost:5173
SIMULATION_INTERVAL_MS=10000
DEMO_SIMULATION_INTERVAL_MS=2500

Frontend .env.example:

VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000

The development default is 10000 ms. Intervals below 10000 ms
skip next-ball prediction windows. The window itself lasts 7000 ms.
Use the challenge-specified interval for submission.

## 16. Testing Requirements

### Unit Testing

- Cricket scoring calculations.
- Legal and illegal deliveries.
- Strike rotation.
- Innings completion.
- Match completion.
- Prediction validation.
- Points calculation.

### Integration Testing

- Registration and login.
- Protected API endpoints.
- Match creation.
- Event persistence.
- Prediction submission.
- Prediction settlement.
- Leaderboard calculation.
- Chat persistence.

### Real-Time Testing

- Multiple simultaneous clients.
- Match-specific rooms.
- Reconnection.
- Missed-event recovery.
- Duplicate event handling.
- Concurrent prediction submissions.

### AI Testing

- Grounded responses.
- Missing match data.
- Invalid questions.
- API timeout.
- API rate limit.
- AI service unavailable.

### Frontend Testing

- Responsive layout.
- Form validation.
- Loading states.
- Error states.
- Socket disconnection.
- Prediction countdown.
- Chat functionality.

## 17. Performance Requirements

- Avoid unnecessary frontend re-renders.
- Use efficient database queries and indexes.
- Paginate historical events and messages.
- Avoid broadcasting unrelated match data.
- Avoid blocking match simulation with AI requests.
- Cache repeated AI summaries where appropriate.
- Clean up socket listeners and simulation timers.
- Test concurrent users according to the challenge rubric.

## 18. Evaluation Priorities

Prioritize:

1. Authentication and authorization.
2. Correct live feed and match data model.
3. Real-time synchronization and recovery.
4. Prediction correctness and concurrency.
5. Fan chat and moderation.
6. Grounded AI functionality.
7. Engineering quality and responsive UI.
8. Optional bonus features.

Use the exact original evaluation rubric for final scoring.

## 19. Definition of Done

The project is complete when:

- All verified mandatory requirements are implemented.
- Frontend and backend run successfully.
- Database connection works.
- Authentication and authorization work.
- Cricket match simulation works correctly.
- Live updates work across multiple clients.
- Reconnection and missed-event recovery work.
- Predictions and leaderboard work.
- Fan chat works.
- Required AI features work.
- AI failures are handled gracefully.
- Relevant tests pass.
- Production builds succeed.
- Frontend and backend are deployed.
- README contains setup and usage instructions.
- No secrets are committed.
- GitHub repository is ready for submission.
- All known limitations are documented.

## 20. Final Deliverables

- GitHub repository URL.
- Deployed frontend URL.
- Deployed backend URL, if required.
- README documentation.
- Environment variable examples.
- API documentation.
- Test instructions and results.
- Demo video, if required.
- Final requirement completion report.
