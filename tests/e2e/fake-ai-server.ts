/** Arranca el doble de pruebas de la IA y vacía la base de datos de pruebas. */
import { Client } from "pg";
import { fakeAnthropic } from "../helpers";

const c = new Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
await c.query(`TRUNCATE "User","Workspace","Job","AuditLog","RateLimit" CASCADE`);
await c.end();
await fakeAnthropic(4010);
