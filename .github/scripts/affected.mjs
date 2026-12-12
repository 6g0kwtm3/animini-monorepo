// Exits 1 when `pnpm pipeline <name>` has real work to do, 0 when it does not.
// Workflows read that through `continue-on-error` + `outcome == 'failure'`.
import { execFileSync } from "node:child_process"

const [name, ...options] = process.argv.slice(2)

const stdout = execFileSync(
	"pnpm",
	["pipeline", name, "--dry-run", "--json", ...options],
	{
		encoding: "utf8",
		shell: process.platform === "win32",
		stdio: ["ignore", "pipe", "inherit"],
	}
)

const { tasks } = JSON.parse(stdout)

process.exit(tasks.some((task) => !task.missingScript) ? 1 : 0)
