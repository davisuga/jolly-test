import { z } from "zod";
import { db } from "../db/client";

const CreateEmployeeSchema = z.object({
	id: z.string().optional(),
	name: z.string().min(1),
	pointBalance: z.number().int().default(0),
});

export const employeesRoutes = {
	"GET /api/employees": async () => {
		const employees = await db.employee.findMany({
			orderBy: { name: "asc" },
			include: {
				_count: { select: { grants: true, events: true } },
			},
		});
		return Response.json(employees);
	},

	"GET /api/employees/:id": async (req: Request) => {
		const url = new URL(req.url);
		const id = url.pathname.split("/").pop();

		const employee = await db.employee.findUnique({
			where: { id },
			include: {
				grants: {
					include: { rule: true, event: true },
					orderBy: { createdAt: "desc" },
					take: 20,
				},
				_count: { select: { grants: true, events: true } },
			},
		});

		if (!employee) {
			return Response.json({ error: "Employee not found" }, { status: 404 });
		}

		return Response.json(employee);
	},

	"POST /api/employees": async (req: Request) => {
		const body = await req.json();
		const parsed = CreateEmployeeSchema.safeParse(body);

		if (!parsed.success) {
			return Response.json({ error: parsed.error.format() }, { status: 400 });
		}

		const employee = await db.employee.create({
			data: {
				id: parsed.data.id ?? crypto.randomUUID(),
				name: parsed.data.name,
				pointBalance: parsed.data.pointBalance,
			},
		});

		return Response.json(employee, { status: 201 });
	},

	"GET /api/employees/:id/grants": async (req: Request) => {
		const url = new URL(req.url);
		const id = url.pathname.split("/")[3];

		const grants = await db.rewardGrant.findMany({
			where: { employeeId: id },
			include: { rule: true, event: true },
			orderBy: { createdAt: "desc" },
		});

		return Response.json(grants);
	},
};
