import { z } from "zod";
import { db } from "../db/client";
import { createRewardEngine } from "../services/engine";

const CreateEventSchema = z.object({
	id: z.string().optional(),
	employeeId: z.string(),
	type: z.string(),
	timestamp: z.string().datetime().optional(),
	metadata: z.record(z.string(), z.unknown()).default({}),
});

const BatchEventsSchema = z.object({
	events: z.array(CreateEventSchema),
});

export const eventsRoutes = {
	"GET /api/events": async (req: Request) => {
		const url = new URL(req.url);
		const employeeId = url.searchParams.get("employeeId");
		const type = url.searchParams.get("type");
		const limit = Number(url.searchParams.get("limit")) || 50;

		const events = await db.event.findMany({
			where: {
				...(employeeId && { employeeId }),
				...(type && { type }),
			},
			orderBy: { timestamp: "desc" },
			take: limit,
			include: { grants: true },
		});

		return Response.json(events);
	},

	"POST /api/events": async (req: Request) => {
		const body = await req.json();
		const parsed = BatchEventsSchema.safeParse(body);

		if (!parsed.success) {
			return Response.json({ error: parsed.error.format() }, { status: 400 });
		}

		const engine = createRewardEngine();
		const results = [];

		for (const eventData of parsed.data.events) {
			// Create event
			const event = await db.event.create({
				data: {
					id: eventData.id ?? crypto.randomUUID(),
					employeeId: eventData.employeeId,
					type: eventData.type,
					timestamp: eventData.timestamp
						? new Date(eventData.timestamp)
						: new Date(),
					metadata: JSON.parse(JSON.stringify(eventData.metadata)),
				},
			});

			// Process rewards
			const processResult = await engine.processEvent(event.id);
			results.push(processResult);
		}

		return Response.json({ processed: results }, { status: 201 });
	},

	"POST /api/events/process": async (req: Request) => {
		const body = (await req.json()) as { eventIds?: unknown };
		const eventIds = z.array(z.string()).parse(body.eventIds);

		const engine = createRewardEngine();
		const results = await engine.processEvents(eventIds);

		return Response.json({ processed: results });
	},
};
