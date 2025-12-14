# Dynamic Rewards Engine

A flexible, rule-based rewards engine that processes employee events and awards points based on configurable conditions. Built with Bun, Prisma, and a custom DSL (Domain Specific Language) for defining reward rules.

## Features

- **Flexible Rule DSL** - Define complex conditions using composable operators
- **Single-file operator extension** - Add new operators by modifying one file
- **LLM-powered conditions** - Use AI to evaluate subjective criteria (via Mastra + OpenAI)
- **Idempotent processing** - Safe to reprocess events without duplicate rewards
- **Type-safe** - Full TypeScript support with Zod validation

## Quick Start

```bash
# Install dependencies
bun install

# Generate Prisma client
bunx prisma generate

# Run database migrations
bunx prisma migrate dev

# Seed the database with sample data
bun run src/db/seed.ts

# Start the server
bun run index.ts
```

## API Endpoints

### Rules
- `GET /api/rules` - List all rules
- `GET /api/rules/:id` - Get a specific rule
- `POST /api/rules` - Create a new rule
- `PATCH /api/rules/:id` - Update a rule
- `DELETE /api/rules/:id` - Delete a rule

### Events
- `GET /api/events` - List events (with optional filters)
- `POST /api/events` - Create and process events
- `POST /api/events/process` - Process existing events

### Employees
- `GET /api/employees` - List all employees
- `GET /api/employees/:id` - Get employee with recent grants
- `POST /api/employees` - Create an employee
- `GET /api/employees/:id/grants` - Get employee's reward grants

## DSL Operators

The rule engine uses a composable DSL for defining conditions:

```typescript
import { eq, and, exists, withinMinutes, llm } from "./src/dsl/operators";

// Simple equality check
const correctMethod = eq("correctClockInMethod", true);

// Time-based condition
const onTime = and(
  exists("clockInTime"),
  withinMinutes("clockInTime", "scheduledStartTime", 15)
);

// LLM-powered evaluation
const helpfulNote = and(
  exists("documentation"),
  llm("documentation", "Is this note helpful and professional?", 0.7)
);
```

### Available Operators

| Operator | Description | Example |
|----------|-------------|---------|
| `eq` | Equal to | `eq("status", "active")` |
| `ne` | Not equal to | `ne("status", "inactive")` |
| `gt` | Greater than | `gt("points", 100)` |
| `gte` | Greater than or equal | `gte("points", 100)` |
| `lt` | Less than | `lt("points", 100)` |
| `lte` | Less than or equal | `lte("points", 100)` |
| `exists` | Field exists and not null | `exists("documentation")` |
| `contains` | String contains substring | `contains("note", "important")` |
| `withinMinutes` | Time difference within N minutes | `withinMinutes("clockIn", "scheduled", 15)` |
| `before` | Time is before another | `before("clockIn", "scheduled")` |
| `after` | Time is after another | `after("clockOut", "scheduled")` |
| `and` | All conditions must match | `and(cond1, cond2, ...)` |
| `or` | Any condition must match | `or(cond1, cond2, ...)` |
| `not` | Negate a condition | `not(condition)` |
| `llm` | AI-powered evaluation | `llm("field", "prompt", threshold)` |

### Adding New Operators

To add a new operator, edit `src/dsl/operators.ts`:

1. Add the schema to `schemas`
2. Add the evaluator to `evaluateFns`
3. Add the entry to `evaluatorMap`
4. Export the builder function

## Assessment Use Cases

The engine supports three key reward scenarios:

1. **On-Time Clock In** (15 points) - Employee clocks in within 15 minutes of scheduled start
2. **Correct Clock-In Method** (10 points) - Employee uses the correct clock-in method
3. **Helpful Documentation** (25 points) - Employee provides helpful, professional notes (AI-evaluated)

## Environment Variables

```bash
DATABASE_URL="file:./prisma/dev.db"  # SQLite database path
OPENAI_API_KEY="sk-..."              # Required for LLM conditions
```

## Testing

```bash
# Run all tests
bun test

# Run with watch mode
bun test --watch
```

## Project Structure

```
├── src/
│   ├── dsl/
│   │   ├── operators.ts    # All operators: schema + evaluator + builder
│   │   ├── interpreter.ts  # Evaluates conditions against data
│   │   ├── types.ts        # Core type definitions
│   │   └── field-accessor.ts
│   ├── db/
│   │   ├── client.ts       # Prisma client
│   │   └── seed.ts         # Database seeding
│   ├── routes/
│   │   ├── rules.ts        # Rule CRUD endpoints
│   │   ├── events.ts       # Event processing endpoints
│   │   └── employees.ts    # Employee endpoints
│   └── services/
│       ├── engine.ts       # Reward processing engine
│       └── mastra.ts       # LLM evaluator using Mastra
├── tests/
│   ├── operators.test.ts   # DSL operator tests
│   └── use-cases.test.ts   # Assessment scenario tests
├── prisma/
│   └── schema.prisma       # Database schema
├── data.json               # Sample data for seeding
└── index.ts                # Server entry point
```

## Tech Stack

- **Runtime**: Bun
- **Database**: SQLite with Prisma ORM
- **Validation**: Zod
- **LLM**: OpenAI via Mastra framework
- **Testing**: bun:test
