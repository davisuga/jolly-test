import dataJson from "../../data.json";
import { and, eq, exists, llm, withinMinutes } from "../dsl/operators";
import { db } from "./client";

interface Profile {
	id: string;
	name: string;
	pointBalance: number;
	onboarded: boolean;
}

interface Visit {
	id: string;
	profileId: string;
	clockInTime: string | null;
	clockOutTime: string | null;
	scheduledStartTime: string;
	scheduledEndTime: string;
	correctClockInMethod: boolean;
	documentation: string | null;
	createdAt: string;
	updatedAt: string;
}

const data = dataJson as { profiles: Profile[]; visits: Visit[] };

const seedRules = [
	{
		id: "rule-on-time",
		name: "On-Time Clock In",
		eventType: "clock_in",
		condition: and(
			exists("clockInTime"),
			withinMinutes("clockInTime", "scheduledStartTime", 15),
		),
		points: 15,
		active: true,
	},
	{
		id: "rule-correct-method",
		name: "Correct Clock-In Method",
		eventType: "clock_in",
		condition: eq("correctClockInMethod", true),
		points: 10,
		active: true,
	},
	{
		id: "rule-helpful-note",
		name: "Helpful Documentation",
		eventType: "clock_in",
		condition: and(
			exists("documentation"),
			llm(
				"documentation",
				"Is this clock-in note helpful, specific, and professional?",
				0.7,
			),
		),
		points: 25,
		active: true,
	},
];

export async function seed() {
	console.log("Seeding database...");

	// Clear existing data
	await db.rewardGrant.deleteMany();
	await db.event.deleteMany();
	await db.rule.deleteMany();
	await db.employee.deleteMany();

	// Seed employees from profiles
	const employees = await Promise.all(
		data.profiles.map((p) =>
			db.employee.create({
				data: {
					id: p.id,
					name: p.name,
					pointBalance: p.pointBalance,
				},
			}),
		),
	);
	console.log(`Created ${employees.length} employees`);

	// Seed rules
	const rules = await Promise.all(
		seedRules.map((r) =>
			db.rule.create({
				data: {
					id: r.id,
					name: r.name,
					eventType: r.eventType,
					condition: JSON.parse(JSON.stringify(r.condition)),
					points: r.points,
					active: r.active,
				},
			}),
		),
	);
	console.log(`Created ${rules.length} rules`);

	// Seed events from visits (as clock_in events)
	const events = await Promise.all(
		data.visits.slice(0, 100).map((v) =>
			db.event.create({
				data: {
					id: v.id,
					employeeId: v.profileId,
					type: "clock_in",
					timestamp: new Date(v.scheduledStartTime),
					metadata: {
						clockInTime: v.clockInTime,
						clockOutTime: v.clockOutTime,
						scheduledStartTime: v.scheduledStartTime,
						scheduledEndTime: v.scheduledEndTime,
						correctClockInMethod: v.correctClockInMethod,
						documentation: v.documentation,
					},
				},
			}),
		),
	);
	console.log(`Created ${events.length} events`);

	console.log("Seed complete!");
}

if (import.meta.main) {
	seed()
		.then(() => process.exit(0))
		.catch((e) => {
			console.error(e);
			process.exit(1);
		});
}
